import crypto from "crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { resetDatabase } from "../db/reset";
import {
  closeDb,
  db,
  pods,
  employees,
  brands,
  processes,
  brandProcesses,
  assignments,
} from "../db";
import {
  generateRoster,
  validateRoster,
  analyzeImpact,
  getIsoWeekKey,
  getMonthDates,
  shiftsOverlap,
} from "../engine";
import {
  loadEngineInput,
  getOrCreateRosterShell,
  generateAndPersistRoster,
  applyOrPreviewEdits,
  publishRosterVersion,
  loadVersionEntries,
} from "../services/roster-service";

describe("Strict Compliance Audit — Blueprint Rev 1.1 & Assessment", () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("Audit Item 5: Every Dec 2026 allocation satisfies capacity <= 1.0, shift compatibility, weekly-off entitlement, max consecutive <= 6, leaves & comp-offs", async () => {
    const input = await loadEngineInput("2026-12");
    const out = generateRoster(input);
    const days = getMonthDates("2026-12");

    // 1. Daily load <= 1.0 & no distinct shift-group overlap
    for (const ent of out.entries) {
      const load = ent.allocations.reduce((s, a) => s + a.loadUnits, 0);
      expect(load).toBeLessThanOrEqual(1.0 + 1e-6);

      for (let i = 0; i < ent.allocations.length; i++) {
        for (let j = i + 1; j < ent.allocations.length; j++) {
          const a = ent.allocations[i];
          const b = ent.allocations[j];
          if (a.shiftGroupId !== b.shiftGroupId) {
            expect(shiftsOverlap(a.shiftStart, a.shiftEnd, b.shiftStart, b.shiftEnd)).toBe(false);
          }
        }
      }
    }

    // 2. Approved leaves & comp-offs strictly honoured
    const e23 = input.employees.find((e) => e.code === "E23")!;
    const e12 = input.employees.find((e) => e.code === "E12")!;
    const e16 = input.employees.find((e) => e.code === "E16")!;
    const e24 = input.employees.find((e) => e.code === "E24")!;

    for (const d of ["2026-12-14", "2026-12-15"]) {
      const ent = out.entries.find((e) => e.employeeId === e23.id && e.date === d)!;
      expect(ent.state).toBe("LEAVE");
      expect(ent.allocations.length).toBe(0);
    }
    const e12Ent = out.entries.find((e) => e.employeeId === e12.id && e.date === "2026-12-21")!;
    expect(e12Ent.state).toBe("LEAVE");
    expect(e12Ent.allocations.length).toBe(0);

    const e16Ent = out.entries.find((e) => e.employeeId === e16.id && e.date === "2026-12-28")!;
    expect(e16Ent.state).toBe("COMP_OFF");
    expect(e16Ent.allocations.length).toBe(0);

    const e24Ent = out.entries.find((e) => e.employeeId === e24.id && e.date === "2026-12-24")!;
    expect(e24Ent.state).toBe("COMP_OFF");
    expect(e24Ent.allocations.length).toBe(0);

    // 3. Weekly-off entitlement & max consecutive <= 6 for all active employees
    const fullWeeks = new Map<string, string[]>();
    for (const d of days) {
      const wk = getIsoWeekKey(d);
      if (!fullWeeks.has(wk)) fullWeeks.set(wk, []);
      fullWeeks.get(wk)!.push(d);
    }

    for (const emp of input.employees) {
      for (const [, wkDates] of fullWeeks) {
        if (wkDates.length < 5) continue;
        const offs = wkDates.filter((d) => {
          const st = out.entries.find((e) => e.employeeId === emp.id && e.date === d)?.state;
          return st === "WEEKLY_OFF" || st === "HOLIDAY" || st === "LEAVE" || st === "COMP_OFF";
        }).length;
        expect(offs).toBeGreaterThanOrEqual(emp.weeklyOffPerWeek);
      }

      let streak = 0;
      for (const d of days) {
        const st = out.entries.find((e) => e.employeeId === emp.id && e.date === d)?.state;
        if (st === "WORK") {
          streak++;
          expect(streak).toBeLessThanOrEqual(emp.maxConsecutiveDays);
        } else {
          streak = 0;
        }
      }
    }
  });

  it("Mandatory Scenario 3 (Full): E23 leave impacts B13 & B14 together + distinct shift-group overlap rejected", async () => {
    const input = await loadEngineInput("2026-12");
    // Remove E23's pre-seeded leave from input to simulate pre-leave baseline
    const preLeaveInput = {
      ...input,
      leaveRequests: input.leaveRequests.filter((l) => {
        const e23 = input.employees.find((e) => e.code === "E23")!;
        return l.employeeId !== e23.id;
      }),
    };
    const baseOut = generateRoster(preLeaveInput);
    const e23 = input.employees.find((e) => e.code === "E23")!;
    const e28 = input.employees.find((e) => e.code === "E28")!;

    const report = analyzeImpact(preLeaveInput, baseOut.entries, {
      type: "leave",
      employeeId: e23.id,
      dateFrom: "2026-12-14",
      dateTo: "2026-12-15",
    });

    const touchedBrandCodes = new Set(report.affected.map((a) => a.brandCode));
    expect(touchedBrandCodes.has("B13")).toBe(true);
    expect(touchedBrandCodes.has("B14")).toBe(true);
    expect(
      report.candidatesByGap.every((g) => g.candidates.some((c) => c.employeeId === e28.id))
    ).toBe(true);

    // Distinct overlapping shift groups rejected by independent validator
    const mutated = baseOut.entries.map((e) => {
      if (e.employeeId === e23.id && e.date === "2026-12-03") {
        return {
          ...e,
          state: "WORK" as const,
          allocations: [
            ...e.allocations,
            {
              brandProcessId: e.allocations[0]?.brandProcessId ?? input.brandProcesses[0].id,
              brandName: "Conflict",
              brandCode: "B99",
              processCode: "CS",
              shiftGroupId: "DISTINCT_09_18",
              shiftStart: "09:00",
              shiftEnd: "18:00",
              loadUnits: 0.1,
            },
          ],
        };
      }
      return e;
    });
    const val = validateRoster(preLeaveInput, mutated);
    expect(val.conflicts.some((c) => c.code === "OVERLAP_ALLOCATION")).toBe(true);
  });

  it("Mandatory Scenario 4: Sunday operation (B01 CS 365) vs E01 Sunday unavailable rule", async () => {
    const input = await loadEngineInput("2026-12");
    const e01 = input.employees.find((e) => e.code === "E01")!;
    const b01 = input.brands.find((b) => b.code === "B01")!;
    const b01Cs = input.brandProcesses.find((bp) => bp.brandCode === "B01" && bp.processCode === "CS")!;

    // E01 unavailable on Sundays + remove E25 backup on B01 CS to test NO_AVAILABLE_ELIGIBLE
    const modInput = {
      ...input,
      availabilityRules: [
        ...input.availabilityRules,
        {
          id: crypto.randomUUID(),
          employeeId: e01.id,
          weekday: 0,
          available: false,
          validFrom: "2026-01-01",
          validTo: null,
        },
      ],
      assignments: input.assignments.filter(
        (a) => !(a.brandProcessId === b01Cs.id && a.role === "BACKUP")
      ),
    };

    const out = generateRoster(modInput);
    const sunEntries = out.entries.filter(
      (e) => e.employeeId === e01.id && ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"].includes(e.date)
    );
    expect(sunEntries.every((e) => e.state === "UNAVAILABLE")).toBe(true);

    const b01SunConflicts = out.validation.conflicts.filter(
      (c) =>
        c.brandId === b01.id &&
        c.processId === b01Cs.processId &&
        c.code === "NO_AVAILABLE_ELIGIBLE"
    );
    expect(b01SunConflicts.length).toBe(4);
  });

  it("Mandatory Scenario 6, 7, 8, 10 (API/Service + Versioning + Publish Gate + 20 Locked Cells)", async () => {
    const shell = await getOrCreateRosterShell("2026-12");
    const v1 = await generateAndPersistRoster({
      rosterId: shell.id,
      actor: "manager@rotabase.local",
      mode: "full",
    });

    // Scenario 8: Publish blocked with 422-equivalent (published: false) due to B04
    const pubBlocked = await publishRosterVersion(v1.versionId, "manager@rotabase.local");
    expect(pubBlocked.published).toBe(false);
    expect(pubBlocked.criticals.every((c) => c.code === "NO_COVER_FOR_WEEKLY_OFF")).toBe(true);

    // Scenario 6: Manual weekly-off move for E08 (B05, DXH) from Sunday 2026-12-06 to Wednesday 2026-12-02
    const input = await loadEngineInput("2026-12");
    const e08 = input.employees.find((e) => e.code === "E08")!;
    const preview = await applyOrPreviewEdits({
      versionId: v1.versionId,
      edits: [
        {
          employeeId: e08.id,
          date: "2026-12-02",
          state: "WEEKLY_OFF",
          isLocked: true,
        },
      ],
      previewOnly: true,
    });
    expect(preview.newConflicts.some((c) => c.explanation.includes("B05"))).toBe(true);

    // Stale If-Match check
    await expect(
      applyOrPreviewEdits({
        versionId: v1.versionId,
        edits: [{ employeeId: e08.id, date: "2026-12-02", state: "WEEKLY_OFF" }],
        expectedVersionNo: 999,
        previewOnly: false,
      })
    ).rejects.toThrow("VERSION_CONFLICT");

    // Save child version v2
    const v2 = await applyOrPreviewEdits({
      versionId: v1.versionId,
      edits: [{ employeeId: e08.id, date: "2026-12-02", state: "WEEKLY_OFF", isLocked: true }],
      expectedVersionNo: v1.versionNo,
      actor: "manager@rotabase.local",
      previewOnly: false,
    });
    expect(v2.versionNo).toBe(2);

    // Scenario 10: Lock 20 manual cells and run incremental regeneration for E12 on 21 Dec
    const v2Entries = await loadVersionEntries(v2.versionId!);
    const e02 = input.employees.find((e) => e.code === "E02")!;
    const e12 = input.employees.find((e) => e.code === "E12")!;
    const lockEdits = v2Entries
      .filter((e) => e.employeeId === e02.id)
      .slice(0, 20)
      .map((e) => ({
        employeeId: e.employeeId,
        date: e.date,
        state: e.state,
        isLocked: true,
      }));
    const v3 = await applyOrPreviewEdits({
      versionId: v2.versionId!,
      edits: lockEdits,
      expectedVersionNo: v2.versionNo,
      actor: "manager@rotabase.local",
      previewOnly: false,
    });

    const v4 = await generateAndPersistRoster({
      rosterId: shell.id,
      actor: "manager@rotabase.local",
      mode: "incremental",
      baseVersionId: v3.versionId,
      affectedEmployeeIds: [e12.id],
      affectedDates: ["2026-12-21"],
    });
    expect(v4.diff.every((d) => d.employeeId !== e02.id)).toBe(true);
  });

  it("Mandatory Scenario 9: Dynamic addition of brand B21 + new process + assignment appears in roster with no code change", async () => {
    const [alphaPod] = await db.select().from(pods);
    const [emp] = await db.select().from(employees);

    const newProcId = crypto.randomUUID();
    await db.insert(processes).values({
      id: newProcId,
      code: "VIP",
      name: "VIP Concierge",
    });

    const newBrandId = crypto.randomUUID();
    await db.insert(brands).values({
      id: newBrandId,
      code: "B21",
      name: "Apex Luxury",
      podId: alphaPod.id,
      active: true,
    });

    const newBpId = crypto.randomUUID();
    await db.insert(brandProcesses).values({
      id: newBpId,
      brandId: newBrandId,
      processId: newProcId,
      calendarMode: "EXCEPT_SUNDAYS_AND_HOLIDAYS",
      shiftStart: "09:00",
      shiftEnd: "18:00",
      shiftGroupId: "G_B21",
      defaultMinStaff: 1,
      validFrom: "2026-01-01",
      validTo: null,
    });

    await db.insert(assignments).values({
      id: crypto.randomUUID(),
      employeeId: emp.id,
      brandProcessId: newBpId,
      role: "BACKUP",
      loadUnits: 0.2,
      validFrom: "2026-01-01",
      validTo: null,
    });

    const input = await loadEngineInput("2026-12");
    const out = generateRoster(input);
    const b21Cov = out.validation.coverageResults.filter((c) => c.brandProcessId === newBpId);
    expect(b21Cov.length).toBe(31);
  });
});
