import {
  getMonthDates,
  isDateInRange,
  isShiftGroupCompatible,
  resolveDemand,
} from "./calendar";
import {
  BackupCandidate,
  EngineInput,
  ImpactAffectedItem,
  ImpactProposal,
  ImpactReport,
  RosterEntryData,
} from "./types";
import { validateRoster } from "./validator";

const EPSILON = 1e-6;

export function rankBackupsForGap(
  input: EngineInput,
  entries: RosterEntryData[],
  date: string,
  brandProcessId: string
): BackupCandidate[] {
  const bp = input.brandProcesses.find((b) => b.id === brandProcessId);
  if (!bp) return [];

  const empMap = new Map(input.employees.map((e) => [e.id, e]));
  const entryMap = new Map(entries.map((e) => [`${e.employeeId}::${e.date}`, e]));

  const eligible = input.assignments.filter(
    (a) =>
      a.brandProcessId === brandProcessId &&
      isDateInRange(date, a.validFrom, a.validTo)
  );

  const candidates: BackupCandidate[] = [];

  for (const asg of eligible) {
    const emp = empMap.get(asg.employeeId);
    if (!emp || emp.status !== "active") continue;

    const ent = entryMap.get(`${emp.id}::${date}`);
    if (!ent) continue;

    // Already allocated to this exact bp on this date
    if (ent.allocations.some((a) => a.brandProcessId === brandProcessId)) continue;

    const currentLoad = ent.allocations.reduce((s, a) => s + a.loadUnits, 0);
    const remaining = Math.max(0, 1.0 - currentLoad);
    const shiftCompat = isShiftGroupCompatible(ent.allocations, {
      shiftGroupId: bp.shiftGroupId,
      shiftStart: bp.shiftStart,
      shiftEnd: bp.shiftEnd,
    });

    const reasons: string[] = [];
    const sideEffects: string[] = [];
    let feasible = true;
    let score = 0;

    if (ent.state !== "WORK") {
      feasible = false;
      reasons.push(`Employee is ${ent.state} on ${date}`);
      if (ent.state === "WEEKLY_OFF") {
        sideEffects.push(`Would require moving ${emp.code}'s weekly off`);
      }
    } else {
      reasons.push(`Available (WORK) on ${date}`);
      score += 50;
    }

    reasons.push(`Eligible as ${asg.role} (requires ${asg.loadUnits.toFixed(2)} load)`);
    if (asg.role === "BACKUP") score += 20;
    else if (asg.role === "SHARED") score += 30;
    else score += 10;

    if (currentLoad + asg.loadUnits > 1.0 + EPSILON) {
      feasible = false;
      reasons.push(
        `Insufficient capacity: current load ${currentLoad.toFixed(2)} + ${asg.loadUnits.toFixed(2)} = ${(currentLoad + asg.loadUnits).toFixed(2)} > 1.00`
      );
    } else {
      reasons.push(
        `Capacity OK: current ${currentLoad.toFixed(2)}, remaining ${remaining.toFixed(2)}`
      );
      score += Math.round(remaining * 30);
    }

    if (!shiftCompat) {
      feasible = false;
      reasons.push(`Shift group conflict (${bp.shiftGroupId} ${bp.shiftStart}-${bp.shiftEnd})`);
    } else {
      reasons.push(`Shift compatible (${bp.shiftGroupId})`);
    }

    if (ent.allocations.length > 0) {
      sideEffects.push(
        `Already covering ${ent.allocations.map((a) => `${a.brandCode}-${a.processCode}`).join(", ")}`
      );
    }

    candidates.push({
      employeeId: emp.id,
      employeeCode: emp.code,
      employeeName: emp.name,
      role: asg.role,
      loadUnits: asg.loadUnits,
      currentDayLoad: currentLoad,
      remainingCapacity: remaining,
      shiftCompatible: shiftCompat,
      feasible,
      score: feasible ? score : score - 100,
      reasons,
      sideEffects,
    });
  }

  return candidates.sort((a, b) => b.score - a.score);
}

export interface ImpactScenario {
  type: "leave" | "unavailability" | "calendar_change" | "assignment_removal";
  employeeId?: string;
  dateFrom?: string;
  dateTo?: string;
  brandProcessId?: string;
  description?: string;
}

export function analyzeImpact(
  input: EngineInput,
  baseEntries: RosterEntryData[],
  scenario: ImpactScenario
): ImpactReport {
  const days = getMonthDates(input.month);
  const bpMap = new Map(input.brandProcesses.map((b) => [b.id, b]));
  const empMap = new Map(input.employees.map((e) => [e.id, e]));

  // Clone entries and apply scenario
  const simulatedEntries: RosterEntryData[] = baseEntries.map((e) => ({
    ...e,
    allocations: e.allocations.map((a) => ({ ...a })),
  }));

  const affectedDatesSet = new Set<string>();
  const employeesTouched = new Set<string>();
  const brandsTouched = new Set<string>();

  if (
    (scenario.type === "leave" || scenario.type === "unavailability") &&
    scenario.employeeId &&
    scenario.dateFrom
  ) {
    const from = scenario.dateFrom;
    const to = scenario.dateTo ?? scenario.dateFrom;
    employeesTouched.add(scenario.employeeId);

    for (const ent of simulatedEntries) {
      if (ent.employeeId === scenario.employeeId && ent.date >= from && ent.date <= to) {
        affectedDatesSet.add(ent.date);
        for (const al of ent.allocations) {
          const bp = bpMap.get(al.brandProcessId);
          if (bp) brandsTouched.add(bp.brandId);
        }
        ent.state = scenario.type === "leave" ? "LEAVE" : "UNAVAILABLE";
        ent.allocations = [];
      }
    }
  } else if (scenario.type === "assignment_removal" && scenario.employeeId && scenario.brandProcessId) {
    employeesTouched.add(scenario.employeeId);
    const bp = bpMap.get(scenario.brandProcessId);
    if (bp) brandsTouched.add(bp.brandId);
    for (const ent of simulatedEntries) {
      const before = ent.allocations.length;
      ent.allocations = ent.allocations.filter(
        (a) => a.brandProcessId !== scenario.brandProcessId
      );
      if (ent.allocations.length !== before) {
        affectedDatesSet.add(ent.date);
      }
    }
  }

  const beforeVal = validateRoster(input, baseEntries);
  const afterVal = validateRoster(input, simulatedEntries);

  const affected: ImpactAffectedItem[] = [];
  const candidatesByGap: ImpactReport["candidatesByGap"] = [];

  for (const afterCov of afterVal.coverageResults) {
    if (!affectedDatesSet.has(afterCov.date) && affectedDatesSet.size > 0) continue;
    const beforeCov = beforeVal.coverageResults.find(
      (c) => c.date === afterCov.date && c.brandProcessId === afterCov.brandProcessId
    );
    const bp = bpMap.get(afterCov.brandProcessId);
    if (!bp) continue;

    if (
      afterCov.status === "GAP" ||
      (beforeCov && beforeCov.actual !== afterCov.actual)
    ) {
      brandsTouched.add(bp.brandId);
      const candidates =
        afterCov.status === "GAP"
          ? rankBackupsForGap(input, simulatedEntries, afterCov.date, bp.id)
          : [];

      const capacityBlocked = candidates.some(
        (c) => !c.feasible && c.reasons.some((r) => r.includes("Insufficient capacity"))
      );

      affected.push({
        date: afterCov.date,
        brandId: bp.brandId,
        brandCode: bp.brandCode,
        brandName: bp.brandName,
        processId: bp.processId,
        processCode: bp.processCode,
        brandProcessId: bp.id,
        required: afterCov.required,
        actualBefore: beforeCov?.actual ?? 0,
        actualAfter: afterCov.actual,
        status:
          afterCov.actual >= afterCov.required
            ? "COVERED"
            : afterCov.actual > 0
            ? "PARTIAL_GAP"
            : "GAP",
        reason:
          afterCov.actual >= afterCov.required
            ? "Covered by remaining staff"
            : capacityBlocked
            ? "Capacity limit reached on remaining eligible staff"
            : "No available eligible employee",
      });

      if (afterCov.status === "GAP") {
        candidatesByGap.push({
          date: afterCov.date,
          brandProcessId: bp.id,
          brandCode: bp.brandCode,
          processCode: bp.processCode,
          candidates,
        });
      }
    }
  }

  // Build greedy feasible proposal across gaps
  const proposals: ImpactProposal[] = [];
  const proposalEntries = simulatedEntries.map((e) => ({
    ...e,
    allocations: e.allocations.map((a) => ({ ...a })),
  }));
  const proposalChanges: ImpactProposal["changes"] = [];
  const residualGaps: string[] = [];

  for (const gap of candidatesByGap) {
    const bp = bpMap.get(gap.brandProcessId);
    if (!bp) continue;
    const ranked = rankBackupsForGap(input, proposalEntries, gap.date, gap.brandProcessId);
    const best = ranked.find((c) => c.feasible);
    if (best) {
      const ent = proposalEntries.find(
        (e) => e.employeeId === best.employeeId && e.date === gap.date
      );
      if (ent) {
        ent.allocations.push({
          brandProcessId: bp.id,
          brandName: bp.brandName,
          brandCode: bp.brandCode,
          processCode: bp.processCode,
          shiftGroupId: bp.shiftGroupId,
          shiftStart: bp.shiftStart,
          shiftEnd: bp.shiftEnd,
          loadUnits: best.loadUnits,
        });
        proposalChanges.push({
          employeeId: best.employeeId,
          date: gap.date,
          brandProcessId: bp.id,
          loadUnits: best.loadUnits,
        });
        employeesTouched.add(best.employeeId);
      }
    } else {
      residualGaps.push(`${gap.date} ${gap.brandCode}-${gap.processCode}`);
    }
  }

  if (proposalChanges.length > 0 || residualGaps.length > 0) {
    const propVal = validateRoster(input, proposalEntries);
    proposals.push({
      id: "prop-best-feasible",
      title:
        residualGaps.length === 0
          ? "Cover all gaps with ranked backups"
          : `Partial cover (${proposalChanges.length} filled, ${residualGaps.length} residual gap(s))`,
      description:
        proposalChanges.length > 0
          ? `Assign ${proposalChanges.length} feasible backup allocation(s) within daily 1.0 load cap.`
          : "No feasible backup fits within remaining daily capacity.",
      changes: proposalChanges,
      resultingConflictsCount: propVal.conflicts.length,
      resultingCriticalCount: propVal.criticalCount,
      residualGaps,
    });
  }

  const emp = scenario.employeeId ? empMap.get(scenario.employeeId) : undefined;
  const trigger =
    scenario.description ??
    `${scenario.type}${emp ? ` for ${emp.code} (${emp.name})` : ""}${scenario.dateFrom ? ` on ${scenario.dateFrom}${scenario.dateTo && scenario.dateTo !== scenario.dateFrom ? `..${scenario.dateTo}` : ""}` : ""}`;

  // Ensure days used
  void days;
  void resolveDemand;

  return {
    trigger,
    affected,
    employeesTouched: Array.from(employeesTouched),
    brandsTouched: Array.from(brandsTouched),
    candidatesByGap,
    proposals,
  };
}

export interface EntryDiff {
  employeeId: string;
  date: string;
  beforeState: string;
  afterState: string;
  beforeAllocations: string[];
  afterAllocations: string[];
}

export function diffRosterEntries(
  before: RosterEntryData[],
  after: RosterEntryData[]
): EntryDiff[] {
  const bMap = new Map(before.map((e) => [`${e.employeeId}::${e.date}`, e]));
  const diffs: EntryDiff[] = [];

  for (const a of after) {
    const b = bMap.get(`${a.employeeId}::${a.date}`);
    const bCodes = (b?.allocations ?? []).map((x) => `${x.brandCode}-${x.processCode}`).sort();
    const aCodes = a.allocations.map((x) => `${x.brandCode}-${x.processCode}`).sort();

    if (
      !b ||
      b.state !== a.state ||
      JSON.stringify(bCodes) !== JSON.stringify(aCodes)
    ) {
      diffs.push({
        employeeId: a.employeeId,
        date: a.date,
        beforeState: b?.state ?? "NONE",
        afterState: a.state,
        beforeAllocations: bCodes,
        afterAllocations: aCodes,
      });
    }
  }
  return diffs;
}
