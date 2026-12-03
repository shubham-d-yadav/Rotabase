import {
  getIsoWeekKey,
  getMonthDates,
  getWeekday,
  isDateInRange,
  resolveDemand,
  shiftsOverlap,
} from "./calendar";
import {
  ConflictData,
  CoverageResultData,
  EngineInput,
  RosterEntryData,
  ValidationResult,
} from "./types";

const EPSILON = 1e-6;

/** Independent validator: recomputes demand, eligibility, daily load, shift-group overlap,
 *  weekly offs, consecutive days, and coverage from raw persisted entries & allocations. */
export function validateRoster(
  input: EngineInput,
  entries: RosterEntryData[]
): ValidationResult {
  const days = getMonthDates(input.month);
  const conflicts: ConflictData[] = [];
  const coverageResults: CoverageResultData[] = [];

  const empMap = new Map(input.employees.map((e) => [e.id, e]));
  const bpMap = new Map(input.brandProcesses.map((bp) => [bp.id, bp]));
  const brandMap = new Map(input.brands.map((b) => [b.id, b]));
  const woRuleMap = new Map(input.weeklyOffRules.map((w) => [w.employeeId, w]));

  // Index entries by (employeeId, date)
  const entryMap = new Map<string, RosterEntryData>();
  for (const e of entries) {
    entryMap.set(`${e.employeeId}::${e.date}`, e);
  }

  // 1. Validate each employee-date entry for hard constraints H1, H2, H3, H5, H8, H9
  for (const entry of entries) {
    const emp = empMap.get(entry.employeeId);
    if (!emp) continue;

    const d = entry.date;
    const wd = getWeekday(d);

    // Approved leave check
    const hasApprovedLeave = input.leaveRequests.some(
      (lr) =>
        lr.employeeId === emp.id &&
        lr.status === "approved" &&
        d >= lr.dateFrom &&
        d <= lr.dateTo
    );

    // Approved comp-off check
    const hasApprovedCompOff = input.compOffs.some(
      (co) =>
        co.employeeId === emp.id &&
        (co.status === "approved" || co.status === "redeemed") &&
        co.redeemOn === d
    );

    // Availability rule check
    const availRule = input.availabilityRules.find(
      (ar) =>
        ar.employeeId === emp.id &&
        ar.weekday === wd &&
        isDateInRange(d, ar.validFrom, ar.validTo)
    );
    const isUnavailableRule = availRule ? !availRule.available : false;

    // Employment dates check
    const isEmployed =
      emp.status === "active" &&
      d >= emp.joinedOn &&
      (emp.leftOn === null || d <= emp.leftOn);

    if (entry.state === "WORK") {
      if (!isEmployed) {
        conflicts.push({
          code: "INACTIVE_EMPLOYEE_SCHEDULED",
          severity: "CRITICAL",
          category: "availability",
          date: d,
          brandId: null,
          processId: null,
          employeeId: emp.id,
          required: null,
          actual: null,
          explanation: `${emp.code} (${emp.name}) is scheduled to work on ${d} outside active employment dates.`,
          suggestionJson: { action: "SET_UNAVAILABLE", employeeId: emp.id, date: d },
        });
      }

      if (hasApprovedLeave) {
        conflicts.push({
          code: "LEAVE_COVERAGE_GAP",
          severity: "CRITICAL",
          category: "leave",
          date: d,
          brandId: null,
          processId: null,
          employeeId: emp.id,
          required: null,
          actual: null,
          explanation: `${emp.code} (${emp.name}) has approved leave on ${d} but is marked WORK.`,
          suggestionJson: { action: "SET_LEAVE", employeeId: emp.id, date: d },
        });
      }

      if (hasApprovedCompOff) {
        conflicts.push({
          code: "COMP_OFF_CONFLICT",
          severity: "CRITICAL",
          category: "availability",
          date: d,
          brandId: null,
          processId: null,
          employeeId: emp.id,
          required: null,
          actual: null,
          explanation: `${emp.code} (${emp.name}) has an approved comp-off on ${d} but is marked WORK.`,
          suggestionJson: { action: "SET_COMP_OFF", employeeId: emp.id, date: d },
        });
      }

      if (isUnavailableRule) {
        conflicts.push({
          code: "AVAILABILITY_VIOLATION",
          severity: "CRITICAL",
          category: "availability",
          date: d,
          brandId: null,
          processId: null,
          employeeId: emp.id,
          required: null,
          actual: null,
          explanation: `${emp.code} (${emp.name}) is marked unavailable on weekday ${wd} (${d}) by availability rules.`,
          suggestionJson: { action: "SET_UNAVAILABLE", employeeId: emp.id, date: d },
        });
      }

      const woRule = woRuleMap.get(emp.id);
      if (woRule && woRule.mode === "FIXED" && woRule.fixedWeekday === wd) {
        conflicts.push({
          code: "FIXED_WEEKLY_OFF_VIOLATED",
          severity: "CRITICAL",
          category: "weekly_off",
          date: d,
          brandId: null,
          processId: null,
          employeeId: emp.id,
          required: null,
          actual: null,
          explanation: `${emp.code} (${emp.name}) has a FIXED weekly off on weekday ${wd} (${d}) but is scheduled to WORK.`,
        });
      }

      // Check H8: actual daily load <= 1.0
      const totalLoad = entry.allocations.reduce((sum, a) => sum + a.loadUnits, 0);
      if (totalLoad > 1.0 + EPSILON) {
        conflicts.push({
          code: "CAPACITY_EXCEEDED",
          severity: "CRITICAL",
          category: "capacity",
          date: d,
          brandId: null,
          processId: null,
          employeeId: emp.id,
          required: 100,
          actual: Math.round(totalLoad * 100),
          explanation: `${emp.code} (${emp.name}) has total scheduled load ${totalLoad.toFixed(2)} > 1.00 on ${d} across ${entry.allocations.map((a) => `${a.brandCode}-${a.processCode}`).join(", ")}.`,
        });
      }

      // Check H8: distinct shift-group overlap
      for (let i = 0; i < entry.allocations.length; i++) {
        for (let j = i + 1; j < entry.allocations.length; j++) {
          const a = entry.allocations[i];
          const b = entry.allocations[j];
          if (a.shiftGroupId === b.shiftGroupId) continue; // Combined work block allowed
          if (shiftsOverlap(a.shiftStart, a.shiftEnd, b.shiftStart, b.shiftEnd)) {
            conflicts.push({
              code: "OVERLAP_ALLOCATION",
              severity: "CRITICAL",
              category: "shift",
              date: d,
              brandId: bpMap.get(a.brandProcessId)?.brandId ?? null,
              processId: bpMap.get(a.brandProcessId)?.processId ?? null,
              employeeId: emp.id,
              required: null,
              actual: null,
              explanation: `${emp.code} (${emp.name}) has overlapping distinct shift groups on ${d}: ${a.brandCode}-${a.processCode} (${a.shiftGroupId} ${a.shiftStart}-${a.shiftEnd}) vs ${b.brandCode}-${b.processCode} (${b.shiftGroupId} ${b.shiftStart}-${b.shiftEnd}).`,
            });
          }
        }
      }

      // Check H3 eligibility & H5 closed-day work
      for (const alloc of entry.allocations) {
        const bp = bpMap.get(alloc.brandProcessId);
        if (!bp) continue;

        const eligible = input.assignments.some(
          (asg) =>
            asg.employeeId === emp.id &&
            asg.brandProcessId === bp.id &&
            isDateInRange(d, asg.validFrom, asg.validTo)
        );
        if (!eligible) {
          conflicts.push({
            code: "INELIGIBLE_ALLOCATION",
            severity: "CRITICAL",
            category: "eligibility",
            date: d,
            brandId: bp.brandId,
            processId: bp.processId,
            employeeId: emp.id,
            required: null,
            actual: null,
            explanation: `${emp.code} (${emp.name}) is not eligible for ${bp.brandCode}-${bp.processCode} on ${d}.`,
          });
        }

        const demand = resolveDemand(
          bp,
          d,
          input.operatingDayRules,
          input.coverageRequirements,
          input.holidays
        );
        if (!demand.isOpen) {
          const isExplicitForce = entry.source === "manual" && Boolean(entry.note);
          conflicts.push({
            code: "CLOSED_DAY_WORK",
            severity: isExplicitForce ? "INFO" : "WARNING",
            category: "calendar",
            date: d,
            brandId: bp.brandId,
            processId: bp.processId,
            employeeId: emp.id,
            required: 0,
            actual: 1,
            explanation: `${emp.code} (${emp.name}) is allocated to ${bp.brandCode}-${bp.processCode} on ${d}, which is a closed day for that process.${isExplicitForce ? " (Manager-forced; comp-off eligible)" : ""}`,
          });
        }
      }
    }

    // Soft preference check (S1: preferred weekly off weekday)
    const woRule = woRuleMap.get(emp.id);
    if (
      entry.state === "WORK" &&
      woRule &&
      woRule.preferredWeekdays.includes(wd)
    ) {
      // Only flag if employee had NO off on their preferred weekday in that ISO week
      const wk = getIsoWeekKey(d);
      const weekDates = days.filter((dt) => getIsoWeekKey(dt) === wk);
      const gotPreferredOff = weekDates.some((dt) => {
        const wkd = getWeekday(dt);
        const e2 = entryMap.get(`${emp.id}::${dt}`);
        return (
          woRule.preferredWeekdays.includes(wkd) &&
          e2 &&
          (e2.state === "WEEKLY_OFF" || e2.state === "HOLIDAY")
        );
      });
      if (!gotPreferredOff) {
        conflicts.push({
          code: "PREFERENCE_VIOLATED",
          severity: "SOFT",
          category: "preference",
          date: d,
          brandId: null,
          processId: null,
          employeeId: emp.id,
          required: null,
          actual: null,
          explanation: `${emp.code} (${emp.name}) worked on preferred weekly-off day ${d}; mandatory coverage took priority.`,
        });
      }
    }
  }

  // 2. Check H6 (weekly offs per full ISO week) and H7 (max consecutive working days)
  const fullWeeks = new Map<string, string[]>();
  for (const d of days) {
    const wk = getIsoWeekKey(d);
    if (!fullWeeks.has(wk)) fullWeeks.set(wk, []);
    fullWeeks.get(wk)!.push(d);
  }

  for (const emp of input.employees) {
    if (emp.status !== "active") continue;

    // Skip pod leads who have no assignments and worksAsLead=false
    const empAssignments = input.assignments.filter((a) => a.employeeId === emp.id);
    if (!emp.worksAsLead && empAssignments.length === 0) continue;

    // Weekly off count per ISO week (only enforce on weeks with >= 5 days in month)
    for (const [wk, wkDates] of fullWeeks.entries()) {
      if (wkDates.length < 5) continue;
      const offCount = wkDates.filter((d) => {
        const ent = entryMap.get(`${emp.id}::${d}`);
        return (
          ent &&
          (ent.state === "WEEKLY_OFF" ||
            ent.state === "HOLIDAY" ||
            ent.state === "LEAVE" ||
            ent.state === "COMP_OFF")
        );
      }).length;
      if (offCount < emp.weeklyOffPerWeek) {
        // Check whether every WORK day in this week is blocked by mandatory sole-resource coverage
        const workDays = wkDates.filter((d) => entryMap.get(`${emp.id}::${d}`)?.state === "WORK");
        let blockingBp: EngineInput["brandProcesses"][number] | null = null;
        const allWorkDaysForced =
          workDays.length > 0 &&
          workDays.every((d) => {
            const primAsgs = empAssignments.filter(
              (a) =>
                (a.role === "PRIMARY" || a.role === "SHARED") &&
                isDateInRange(d, a.validFrom, a.validTo)
            );
            for (const a of primAsgs) {
              const bp = bpMap.get(a.brandProcessId);
              if (!bp) continue;
              const dem = resolveDemand(
                bp,
                d,
                input.operatingDayRules,
                input.coverageRequirements,
                input.holidays
              );
              if (!dem.isOpen) continue;
              const altWorking = input.assignments.filter(
                (x) =>
                  x.brandProcessId === a.brandProcessId &&
                  x.employeeId !== emp.id &&
                  isDateInRange(d, x.validFrom, x.validTo) &&
                  entryMap.get(`${x.employeeId}::${d}`)?.state === "WORK"
              ).length;
              if (altWorking < dem.required) {
                if (!blockingBp) blockingBp = bp;
                return true;
              }
            }
            return false;
          });

        if (allWorkDaysForced && blockingBp) {
          const bbp: EngineInput["brandProcesses"][number] = blockingBp;
          const bpLabel = `${bbp.brandCode}-${bbp.processCode}`;
          conflicts.push({
            code: "WEEKLY_OFF_UNPLACEABLE",
            severity: "CRITICAL",
            category: "weekly_off",
            date: wkDates[0],
            brandId: bbp.brandId,
            processId: bbp.processId,
            employeeId: emp.id,
            required: emp.weeklyOffPerWeek,
            actual: offCount,
            explanation: `${emp.code} (${emp.name}) has no placeable weekly-off day in ${wk} because ${bpLabel} requires mandatory coverage every day with no available backup. Assign a backup or grant a comp-off.`,
          });
        } else {
          conflicts.push({
            code: "WEEKLY_OFF_MISSING",
            severity: "CRITICAL",
            category: "weekly_off",
            date: wkDates[0],
            brandId: null,
            processId: null,
            employeeId: emp.id,
            required: emp.weeklyOffPerWeek,
            actual: offCount,
            explanation: `${emp.code} (${emp.name}) has ${offCount} off day(s) in ${wk}, below required ${emp.weeklyOffPerWeek}.`,
          });
        }
      }
    }

    // Max consecutive working days
    let streak = 0;
    for (const d of days) {
      const ent = entryMap.get(`${emp.id}::${d}`);
      if (ent?.state === "WORK") {
        streak++;
        if (streak === emp.maxConsecutiveDays + 1) {
          conflicts.push({
            code: "MAX_CONSECUTIVE_DAYS",
            severity: "CRITICAL",
            category: "rule",
            date: d,
            brandId: null,
            processId: null,
            employeeId: emp.id,
            required: emp.maxConsecutiveDays,
            actual: streak,
            explanation: `${emp.code} (${emp.name}) exceeds max ${emp.maxConsecutiveDays} consecutive working days on ${d}.`,
          });
        }
      } else {
        streak = 0;
      }
    }
  }

  // 3. Recompute coverage for every (brand_process, date)
  for (const bp of input.brandProcesses) {
    const brand = brandMap.get(bp.brandId);
    if (brand && !brand.active) continue;

    // Check if this brand_process is single-resource with 0 backups
    const activeAsgs = input.assignments.filter((a) => a.brandProcessId === bp.id);
    const primaryCount = activeAsgs.filter((a) => a.role === "PRIMARY" || a.role === "SHARED").length;
    const backupCount = activeAsgs.filter((a) => a.role === "BACKUP").length;

    for (const d of days) {
      const demand = resolveDemand(
        bp,
        d,
        input.operatingDayRules,
        input.coverageRequirements,
        input.holidays
      );

      let actual = 0;
      for (const emp of input.employees) {
        const ent = entryMap.get(`${emp.id}::${d}`);
        if (!ent || ent.state !== "WORK") continue;
        if (ent.allocations.some((a) => a.brandProcessId === bp.id)) {
          actual++;
        }
      }

      if (!demand.isOpen) {
        coverageResults.push({
          date: d,
          brandProcessId: bp.id,
          required: 0,
          actual,
          status: "CLOSED",
        });
        continue;
      }

      const status =
        actual < demand.required
          ? "GAP"
          : actual > demand.required
          ? "OVERSTAFFED"
          : "COVERED";

      coverageResults.push({
        date: d,
        brandProcessId: bp.id,
        required: demand.required,
        actual,
        status,
      });

      if (actual < demand.required) {
        // Diagnose exact reason for the gap
        const eligibleOnDate = activeAsgs.filter((a) =>
          isDateInRange(d, a.validFrom, a.validTo)
        );

        const offPrimary = eligibleOnDate.find((a) => {
          const ent = entryMap.get(`${a.employeeId}::${d}`);
          return ent && ent.state === "WEEKLY_OFF";
        });
        const leavePrimary = eligibleOnDate.find((a) => {
          const ent = entryMap.get(`${a.employeeId}::${d}`);
          return ent && ent.state === "LEAVE";
        });
        const unavailPrimary = eligibleOnDate.find((a) => {
          const ent = entryMap.get(`${a.employeeId}::${d}`);
          return ent && ent.state === "UNAVAILABLE";
        });

        let code = "INSUFFICIENT_STAFF";
        let category = "coverage";
        let reasonDetail = `Required ${demand.required}, scheduled ${actual}.`;

        if (primaryCount === 1 && backupCount === 0 && offPrimary) {
          code = "NO_COVER_FOR_WEEKLY_OFF";
          category = "single_resource";
          const emp = empMap.get(offPrimary.employeeId);
          reasonDetail = `${bp.brandCode} (${bp.brandName}) ${bp.processCode} requires ${demand.required} on ${d}, but sole assigned employee ${emp?.code ?? ""} (${emp?.name ?? ""}) is on weekly off with no backup assigned.`;
        } else if (leavePrimary) {
          code = "LEAVE_COVERAGE_GAP";
          category = "leave";
          const emp = empMap.get(leavePrimary.employeeId);
          const empBrands = new Set(
            input.assignments
              .filter((x) => x.employeeId === leavePrimary.employeeId && x.role !== "BACKUP")
              .map((x) => bpMap.get(x.brandProcessId)?.brandCode)
          );
          reasonDetail = `${bp.brandCode}-${bp.processCode} requires ${demand.required} on ${d}, scheduled ${actual}. ${emp?.code} (${emp?.name}) is on approved leave${empBrands.size > 1 ? ` (cross-brand impact across ${Array.from(empBrands).join(", ")})` : ""}.`;
        } else if (unavailPrimary && actual === 0) {
          code = "NO_AVAILABLE_ELIGIBLE";
          category = "availability";
          const emp = empMap.get(unavailPrimary.employeeId);
          reasonDetail = `${bp.brandCode}-${bp.processCode} is open on ${d} (requires ${demand.required}), but assigned employee ${emp?.code} (${emp?.name}) is marked unavailable with no available backup.`;
        } else if (offPrimary) {
          code = "WEEKLY_OFF_COVERAGE_CONFLICT";
          category = "weekly_off";
          const emp = empMap.get(offPrimary.employeeId);
          reasonDetail = `${bp.brandCode}-${bp.processCode} requires ${demand.required} on ${d}, scheduled ${actual} because ${emp?.code} (${emp?.name}) is on weekly off.`;
        } else {
          // Check if an eligible backup was blocked by capacity
          const capBlocked = eligibleOnDate.find((a) => {
            const ent = entryMap.get(`${a.employeeId}::${d}`);
            if (!ent || ent.state !== "WORK") return false;
            const used = ent.allocations.reduce((s, x) => s + x.loadUnits, 0);
            return !ent.allocations.some((x) => x.brandProcessId === bp.id) && used + a.loadUnits > 1.0 + EPSILON;
          });
          if (capBlocked) {
            const emp = empMap.get(capBlocked.employeeId);
            const ent = entryMap.get(`${capBlocked.employeeId}::${d}`)!;
            const used = ent.allocations.reduce((s, x) => s + x.loadUnits, 0);
            reasonDetail = `${bp.brandCode}-${bp.processCode} requires ${demand.required} on ${d}, scheduled ${actual}. Eligible employee ${emp?.code} (${emp?.name}) lacks capacity (current load ${used.toFixed(2)} + ${capBlocked.loadUnits.toFixed(2)} > 1.00).`;
          }
        }

        conflicts.push({
          code,
          severity: "CRITICAL",
          category,
          date: d,
          brandId: bp.brandId,
          processId: bp.processId,
          employeeId: offPrimary?.employeeId ?? leavePrimary?.employeeId ?? unavailPrimary?.employeeId ?? null,
          required: demand.required,
          actual,
          explanation: reasonDetail,
          suggestionJson: {
            brandProcessId: bp.id,
            date: d,
            action: "ASSIGN_BACKUP_OR_ADJUST_OFF",
          },
        });
      }
    }
  }

  const criticalCount = conflicts.filter((c) => c.severity === "CRITICAL").length;
  const warningCount = conflicts.filter((c) => c.severity === "WARNING").length;
  const softCount = conflicts.filter((c) => c.severity === "SOFT").length;
  const infoCount = conflicts.filter((c) => c.severity === "INFO").length;

  return {
    solverStatus: criticalCount === 0 ? "FEASIBLE" : "PARTIAL",
    coverageResults,
    conflicts,
    criticalCount,
    warningCount,
    softCount,
    infoCount,
  };
}
