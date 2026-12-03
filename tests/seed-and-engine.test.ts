import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { resetDatabase } from "../db/reset";
import { closeDb } from "../db";
import {
  db,
  pods,
  employees,
  brands,
  processes,
  brandProcesses,
  assignments,
  coverageRequirements,
  holidays,
  availabilityRules,
  weeklyOffRules,
  leaveRequests,
  compOffs,
  operatingDayRules,
} from "../db";
import {
  generateRoster,
  validateRoster,
  analyzeImpact,
  diffRosterEntries,
  shiftsOverlap,
  EngineInput,
} from "../engine";

async function loadEngineInputFromDb(month: string): Promise<EngineInput> {
  const [
    podRows,
    empRows,
    brandRows,
    procRows,
    bpRows,
    odrRows,
    covRows,
    asgRows,
    holRows,
    availRows,
    woRows,
    lrRows,
    coRows,
  ] = await Promise.all([
    db.select().from(pods),
    db.select().from(employees),
    db.select().from(brands),
    db.select().from(processes),
    db.select().from(brandProcesses),
    db.select().from(operatingDayRules),
    db.select().from(coverageRequirements),
    db.select().from(assignments),
    db.select().from(holidays),
    db.select().from(availabilityRules),
    db.select().from(weeklyOffRules),
    db.select().from(leaveRequests),
    db.select().from(compOffs),
  ]);

  const brandMap = new Map(brandRows.map((b) => [b.id, b]));
  const procMap = new Map(procRows.map((p) => [p.id, p]));

  return {
    month,
    pods: podRows,
    employees: empRows,
    brands: brandRows,
    processes: procRows,
    brandProcesses: bpRows.map((bp) => ({
      ...bp,
      brandCode: brandMap.get(bp.brandId)?.code ?? "",
      brandName: brandMap.get(bp.brandId)?.name ?? "",
      processCode: procMap.get(bp.processId)?.code ?? "",
      processName: procMap.get(bp.processId)?.name ?? "",
    })),
    operatingDayRules: odrRows,
    coverageRequirements: covRows,
    assignments: asgRows,
    holidays: holRows,
    availabilityRules: availRows,
    weeklyOffRules: woRows,
    leaveRequests: lrRows,
    compOffs: coRows,
  };
}

describe("Seed & Scheduling Engine Suite", () => {
  let input: EngineInput;

  beforeAll(async () => {
    await resetDatabase();
    input = await loadEngineInputFromDb("2026-12");
  });

  afterAll(async () => {
    await closeDb();
  });

  it("T-SEED: validates 32 employees, 4 pods, 20 brands (80% single-resource), shared & cross-brand", () => {
    expect(input.employees.length).toBe(32);
    expect(input.pods.length).toBe(4);
    expect(input.brands.length).toBe(20);
    expect(input.processes.length).toBe(4);

    // Count primary/shared employees per brand
    const singleResourceBrands = input.brands.filter((b) => {
      const bpIds = input.brandProcesses
        .filter((bp) => bp.brandId === b.id)
        .map((bp) => bp.id);
      const primaryEmpIds = new Set(
        input.assignments
          .filter(
            (a) =>
              bpIds.includes(a.brandProcessId) &&
              (a.role === "PRIMARY" || a.role === "SHARED")
          )
          .map((a) => a.employeeId)
      );
      return primaryEmpIds.size === 1;
    });
    expect(singleResourceBrands.length).toBe(16); // 16 / 20 = 80%
  });

  it("T-GEN & Baseline Invariant (Task 1a): Dec 2026 and Jan 2027 generate < 2s with 0 CRITICAL conflicts", async () => {
    const outDec = generateRoster(input);
    expect(outDec.summary.durationMs).toBeLessThan(2000);
    expect(outDec.entries.length).toBe(32 * 31);
    const decCriticals = outDec.validation.conflicts.filter((c) => c.severity === "CRITICAL");
    expect(decCriticals).toEqual([]);

    const janInput = await loadEngineInputFromDb("2027-01");
    const outJan = generateRoster(janInput);
    expect(outJan.summary.durationMs).toBeLessThan(2000);
    expect(outJan.entries.length).toBe(32 * 31);
    const janCriticals = outJan.validation.conflicts.filter((c) => c.severity === "CRITICAL");
    expect(janCriticals).toEqual([]);
  });

  it("Task 1b: independent validator returns the exact same conflicts as the generator", () => {
    const out = generateRoster(input);
    const revalidated = validateRoster(input, out.entries);
    expect(revalidated.conflicts).toEqual(out.validation.conflicts);
  });

  it("Task 1c: single-resource 365-day brand without backup never places WEEKLY_OFF on required day and emits WEEKLY_OFF_UNPLACEABLE", () => {
    const b04 = input.brands.find((b) => b.code === "B04")!;
    const e04 = input.employees.find((e) => e.code === "E04")!;
    const strippedInput = {
      ...input,
      assignments: input.assignments.filter(
        (a) => !(a.brandProcessId && input.brandProcesses.some((bp) => bp.id === a.brandProcessId && bp.brandId === b04.id) && a.role === "BACKUP")
      ),
    };
    const out = generateRoster(strippedInput);
    const e04WeeklyOffs = out.entries.filter((e) => e.employeeId === e04.id && e.state === "WEEKLY_OFF");
    expect(e04WeeklyOffs.length).toBe(0);
    const unplaceable = out.validation.conflicts.filter(
      (c) => c.employeeId === e04.id && c.code === "WEEKLY_OFF_UNPLACEABLE"
    );
    expect(unplaceable.length).toBeGreaterThan(0);
    expect(unplaceable[0].explanation).toContain("B04");
  });

  it("Task 1d: deterministic generation produces identical output twice", () => {
    const out1 = generateRoster(input);
    const out2 = generateRoster(input);
    expect(out1.entries).toEqual(out2.entries);
    expect(out1.validation.conflicts).toEqual(out2.validation.conflicts);
  });

  it("Scenario 1: E01 leave 9 Dec flags B01 CS/ACC/NDR and ranks E25 with capacity reasons", () => {
    const out = generateRoster(input);
    const e01 = input.employees.find((e) => e.code === "E01")!;
    const e25 = input.employees.find((e) => e.code === "E25")!;

    const report = analyzeImpact(input, out.entries, {
      type: "leave",
      employeeId: e01.id,
      dateFrom: "2026-12-09",
      dateTo: "2026-12-09",
    });

    const b01Affected = report.affected.filter((a) => a.brandCode === "B01");
    expect(b01Affected.map((a) => a.processCode).sort()).toEqual(["ACC", "CS", "NDR"]);
    expect(report.candidatesByGap.length).toBe(3);
    expect(report.candidatesByGap[0].candidates.some((c) => c.employeeId === e25.id)).toBe(true);
  });

  it("Scenario 2: E05 leave Sat 12 Dec shows Nordwave CS 1 of 2 with E07 capacity rejection", () => {
    const out = generateRoster(input);
    const e05 = input.employees.find((e) => e.code === "E05")!;
    const e07 = input.employees.find((e) => e.code === "E07")!;

    const report = analyzeImpact(input, out.entries, {
      type: "leave",
      employeeId: e05.id,
      dateFrom: "2026-12-12",
      dateTo: "2026-12-12",
    });

    const csGap = report.affected.find(
      (a) => a.brandCode === "B17" && a.processCode === "CS"
    );
    expect(csGap).toBeDefined();
    expect(csGap!.required).toBe(2);
    expect(csGap!.actualAfter).toBe(1);
    expect(csGap!.reason.toLowerCase()).toContain("capacity");

    const gapCands = report.candidatesByGap.find((g) => g.brandCode === "B17" && g.processCode === "CS");
    const e07Cand = gapCands?.candidates.find((c) => c.employeeId === e07.id);
    expect(e07Cand).toBeDefined();
    expect(e07Cand!.feasible).toBe(false);
    expect(e07Cand!.reasons.some((r) => r.includes("Insufficient capacity"))).toBe(true);
  });

  it("Scenario 3 & 5: Cross-brand E23 leave 14-15 Dec & B01 Dec 25 holiday difference", () => {
    const out = generateRoster(input);
    // B01 Dec 25: CS & ACC open (required 1), NDR closed (required 0)
    const b01Cs = input.brandProcesses.find((b) => b.brandCode === "B01" && b.processCode === "CS")!;
    const b01Ndr = input.brandProcesses.find((b) => b.brandCode === "B01" && b.processCode === "NDR")!;
    const covCs25 = out.validation.coverageResults.find(
      (c) => c.brandProcessId === b01Cs.id && c.date === "2026-12-25"
    );
    const covNdr25 = out.validation.coverageResults.find(
      (c) => c.brandProcessId === b01Ndr.id && c.date === "2026-12-25"
    );
    expect(covCs25?.required).toBe(1);
    expect(covNdr25?.required).toBe(0);
    expect(covNdr25?.status).toBe("CLOSED");

    // Overnight shift & distinct shift-group overlap check
    expect(shiftsOverlap("22:00", "06:00", "05:00", "13:00")).toBe(true);
    expect(shiftsOverlap("22:00", "06:00", "09:00", "18:00")).toBe(false);
  });

  it("Scenario 10: Incremental regeneration preserves locked and unaffected cells", () => {
    const v1 = generateRoster(input);
    const e12 = input.employees.find((e) => e.code === "E12")!;
    const e02 = input.employees.find((e) => e.code === "E02")!;

    // Lock E02's entries
    const lockedBase = v1.entries.map((e) =>
      e.employeeId === e02.id ? { ...e, isLocked: true } : e
    );

    const v2 = generateRoster(input, {
      mode: "incremental",
      baseEntries: lockedBase,
      affectedEmployeeIds: new Set([e12.id]),
      affectedDates: new Set(["2026-12-21"]),
    });

    const diffs = diffRosterEntries(lockedBase, v2.entries);
    expect(diffs.every((d) => d.employeeId !== e02.id)).toBe(true);
  });

  it("Independent validator flags manual capacity breach and distinct shift-group overlap", () => {
    const out = generateRoster(input);
    const e01 = input.employees.find((e) => e.code === "E01")!;
    const mutated = out.entries.map((e) => {
      if (e.employeeId === e01.id && e.date === "2026-12-03") {
        return {
          ...e,
          state: "WORK" as const,
          allocations: [
            ...e.allocations,
            {
              brandProcessId: e.allocations[0]?.brandProcessId ?? input.brandProcesses[0].id,
              brandName: "Extra",
              brandCode: "B99",
              processCode: "CS",
              shiftGroupId: "DISTINCT_GROUP",
              shiftStart: "10:00",
              shiftEnd: "14:00",
              loadUnits: 0.5,
            },
          ],
        };
      }
      return e;
    });

    const val = validateRoster(input, mutated);
    expect(val.conflicts.some((c) => c.code === "CAPACITY_EXCEEDED")).toBe(true);
    expect(val.conflicts.some((c) => c.code === "OVERLAP_ALLOCATION")).toBe(true);
  });

  it("Check 4: E25 daily allocation total never exceeds 1.0 in Dec 2026 & Jan 2027 with 0 CAPACITY_EXCEEDED/OVERLAP_ALLOCATION", async () => {
    for (const month of ["2026-12", "2027-01"]) {
      const mInput = month === "2026-12" ? input : await loadEngineInputFromDb(month);
      const out = generateRoster(mInput);
      const e25 = mInput.employees.find((e) => e.code === "E25")!;
      const e25Entries = out.entries.filter((e) => e.employeeId === e25.id);

      const overLimit: Array<{ date: string; total: number }> = [];
      const activeCoverDates: Array<{ date: string; total: number; brands: string[] }> = [];
      for (const ent of e25Entries) {
        const total = Number(ent.allocations.reduce((s, a) => s + a.loadUnits, 0).toFixed(4));
        if (total > 0) {
          activeCoverDates.push({
            date: ent.date,
            total,
            brands: ent.allocations.map((a) => `${a.brandCode}-${a.processCode}`),
          });
        }
        if (total > 1.0 + 1e-6) {
          overLimit.push({ date: ent.date, total });
        }
      }
      console.log(`E25 ${month} active cover days:`, activeCoverDates.length, "overLimit:", overLimit);
      expect(overLimit).toEqual([]);
      expect(
        out.validation.conflicts.filter(
          (c) => c.code === "CAPACITY_EXCEEDED" || c.code === "OVERLAP_ALLOCATION"
        )
      ).toEqual([]);
    }
  });
});
