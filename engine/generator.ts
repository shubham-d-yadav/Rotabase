import {
  getIsoWeekKey,
  getMonthDates,
  getWeekday,
  isDateInRange,
  isHolidayForBrand,
  isShiftGroupCompatible,
  resolveDemand,
} from "./calendar";
import {
  EngineAssignment,
  EngineBrandProcess,
  EngineEmployee,
  EngineInput,
  EntryState,
  RosterAllocationData,
  RosterEntryData,
  RosterOutput,
} from "./types";
import { validateRoster } from "./validator";

const EPSILON = 1e-6;

export interface GenerateOptions {
  mode?: "full" | "incremental";
  baseEntries?: RosterEntryData[];
  affectedEmployeeIds?: Set<string>;
  affectedDates?: Set<string>;
}

export function generateRoster(
  input: EngineInput,
  options: GenerateOptions = {}
): RosterOutput {
  const startMs = Date.now();
  const days = getMonthDates(input.month);
  const mode = options.mode ?? "full";

  const bpMap = new Map(input.brandProcesses.map((bp) => [bp.id, bp]));
  const woRuleMap = new Map(input.weeklyOffRules.map((w) => [w.employeeId, w]));

  // 1. Resolve demand[bp.id][date]
  const demandMap = new Map<string, { isOpen: boolean; required: number }>();
  for (const bp of input.brandProcesses) {
    for (const d of days) {
      demandMap.set(
        `${bp.id}::${d}`,
        resolveDemand(
          bp,
          d,
          input.operatingDayRules,
          input.coverageRequirements,
          input.holidays
        )
      );
    }
  }

  const activeEmployees = input.employees.filter((e) => e.status === "active");

  // Helper: get valid assignments for employee on date
  const getEmpAssignments = (empId: string, d: string): EngineAssignment[] =>
    input.assignments.filter(
      (a) => a.employeeId === empId && isDateInRange(d, a.validFrom, a.validTo)
    );

  // Helper: check if all primary/shared brand-processes for emp are closed on date d
  const areAllPrimaryClosed = (empId: string, d: string): boolean => {
    const prim = getEmpAssignments(empId, d).filter(
      (a) => a.role === "PRIMARY" || a.role === "SHARED"
    );
    if (prim.length === 0) return true;
    return prim.every((a) => !demandMap.get(`${a.brandProcessId}::${d}`)?.isOpen);
  };

  // 2. Initialize entries & hard blocks
  const entryMap = new Map<string, RosterEntryData>();
  const baseMap = new Map<string, RosterEntryData>();
  if (mode === "incremental" && options.baseEntries) {
    for (const be of options.baseEntries) {
      baseMap.set(`${be.employeeId}::${be.date}`, be);
    }
  }

  for (const emp of activeEmployees) {
    const woRule = woRuleMap.get(emp.id);

    for (const d of days) {
      const key = `${emp.id}::${d}`;
      const base = baseMap.get(key);

      // In incremental mode, preserve locked entries or unaffected entries
      if (mode === "incremental" && base) {
        const isAffected =
          (options.affectedEmployeeIds?.has(emp.id) ?? false) ||
          (options.affectedDates?.has(d) ?? false);
        if (base.isLocked || !isAffected) {
          entryMap.set(key, {
            ...base,
            allocations: base.allocations.map((a) => ({ ...a })),
          });
          continue;
        }
      }

      const wd = getWeekday(d);
      let state: EntryState = "WORK";

      const isEmployed =
        d >= emp.joinedOn && (emp.leftOn === null || d <= emp.leftOn);
      const hasLeave = input.leaveRequests.some(
        (lr) =>
          lr.employeeId === emp.id &&
          lr.status === "approved" &&
          d >= lr.dateFrom &&
          d <= lr.dateTo
      );
      const hasCompOff = input.compOffs.some(
        (co) =>
          co.employeeId === emp.id &&
          (co.status === "approved" || co.status === "redeemed") &&
          co.redeemOn === d
      );
      const availRule = input.availabilityRules.find(
        (ar) =>
          ar.employeeId === emp.id &&
          ar.weekday === wd &&
          isDateInRange(d, ar.validFrom, ar.validTo)
      );

      if (!isEmployed || (availRule && !availRule.available)) {
        state = "UNAVAILABLE";
      } else if (hasLeave) {
        state = "LEAVE";
      } else if (hasCompOff) {
        state = "COMP_OFF";
      } else if (woRule?.mode === "FIXED" && woRule.fixedWeekday === wd) {
        state = "WEEKLY_OFF";
      } else {
        // If all of employee's primary brand-processes are closed due to a holiday, mark HOLIDAY
        const prim = getEmpAssignments(emp.id, d).filter(
          (a) => a.role === "PRIMARY" || a.role === "SHARED"
        );
        if (
          prim.length > 0 &&
          prim.every((a) => {
            const bp = bpMap.get(a.brandProcessId);
            if (!bp) return false;
            const dem = demandMap.get(`${bp.id}::${d}`);
            return (
              !dem?.isOpen &&
              Boolean(isHolidayForBrand(d, bp.brandId, input.holidays))
            );
          })
        ) {
          state = "HOLIDAY";
        }
      }

      // If all primary processes are closed on Sunday (e.g. EXCEPT_SUNDAYS_AND_HOLIDAYS), mark Sunday as WEEKLY_OFF
      if (state === "WORK" && wd === 0 && areAllPrimaryClosed(emp.id, d)) {
        state = "WEEKLY_OFF";
      }

      entryMap.set(key, {
        employeeId: emp.id,
        date: d,
        state,
        isLocked: false,
        source: "engine",
        allocations: [],
      });
    }
  }

  // 3. Group dates by ISO week
  const weeks = new Map<string, string[]>();
  for (const d of days) {
    const wk = getIsoWeekKey(d);
    if (!weeks.has(wk)) weeks.set(wk, []);
    weeks.get(wk)!.push(d);
  }

  // Sort employees by constrainedness: primary single-resource owners first, then shared, then floaters, then leads
  const sortedEmps = [...activeEmployees].sort((a, b) => {
    const aAsgs = input.assignments.filter((x) => x.employeeId === a.id);
    const bAsgs = input.assignments.filter((x) => x.employeeId === b.id);
    const aPrim = aAsgs.filter((x) => x.role === "PRIMARY").length;
    const bPrim = bAsgs.filter((x) => x.role === "PRIMARY").length;
    if (aPrim !== bPrim) return bPrim - aPrim;
    const aShared = aAsgs.filter((x) => x.role === "SHARED").length;
    const bShared = bAsgs.filter((x) => x.role === "SHARED").length;
    if (aShared !== bShared) return bShared - aShared;
    return a.code.localeCompare(b.code);
  });

  // Track reserved backup capacity per (floater, date) during weekly-off planning
  const reservedBackupLoad = new Map<string, number>();

  // 4. Place weekly offs per ISO week
  for (const emp of sortedEmps) {
    const empAsgs = input.assignments.filter((x) => x.employeeId === emp.id);
    if (!emp.worksAsLead && empAsgs.length === 0) {
      // Pod lead not rostered on brands: give Sunday off cleanly
      for (const d of days) {
        const ent = entryMap.get(`${emp.id}::${d}`)!;
        if (ent.state === "WORK" && getWeekday(d) === 0) {
          ent.state = "WEEKLY_OFF";
        }
      }
      continue;
    }

    const woRule = woRuleMap.get(emp.id);
    const preferred = woRule?.preferredWeekdays ?? [0];

    // Shared helper: checks if emp can take WEEKLY_OFF on d without leaving any open primary/shared process uncovered
    const evaluateDayOff = (d: string) => {
      const wd = getWeekday(d);
      const allClosed = areAllPrimaryClosed(emp.id, d);
      let coverable = true;
      const primOnD = getEmpAssignments(emp.id, d).filter(
        (a) => a.role === "PRIMARY" || a.role === "SHARED"
      );
      const simulatedReservations: Array<{ key: string; load: number }> = [];

      for (const asg of primOnD) {
        const dem = demandMap.get(`${asg.brandProcessId}::${d}`);
        if (!dem?.isOpen) continue;

        const others = input.assignments.filter(
          (x) =>
            x.brandProcessId === asg.brandProcessId &&
            x.employeeId !== emp.id &&
            isDateInRange(d, x.validFrom, x.validTo)
        );

        const availableOthers = others.filter((o) => {
          const oEnt = entryMap.get(`${o.employeeId}::${d}`);
          if (!oEnt || oEnt.state !== "WORK") return false;
          const oPrimLoad = getEmpAssignments(o.employeeId, d)
            .filter((pa) => {
              if (pa.role === "BACKUP") return false;
              return demandMap.get(`${pa.brandProcessId}::${d}`)?.isOpen;
            })
            .reduce((s, pa) => s + pa.loadUnits, 0);
          const resLoad = reservedBackupLoad.get(`${o.employeeId}::${d}`) ?? 0;
          if (o.role === "BACKUP") {
            return oPrimLoad + resLoad + o.loadUnits <= 1.0 + EPSILON;
          }
          return true;
        });

        if (availableOthers.length < dem.required) {
          coverable = false;
          break;
        }

        const sharedOthers = availableOthers.filter((o) => o.role !== "BACKUP");
        if (sharedOthers.length < dem.required) {
          const bkp = availableOthers.find((o) => o.role === "BACKUP");
          if (bkp) {
            simulatedReservations.push({
              key: `${bkp.employeeId}::${d}`,
              load: bkp.loadUnits,
            });
          }
        }
      }

      return { wd, allClosed, coverable, simulatedReservations };
    };

    for (const [, wkDates] of weeks.entries()) {
      if (wkDates.length < 5) continue;

      const existingOffs = wkDates.filter((d) => {
        const st = entryMap.get(`${emp.id}::${d}`)?.state;
        return (
          st === "WEEKLY_OFF" ||
          st === "HOLIDAY" ||
          st === "LEAVE" ||
          st === "COMP_OFF"
        );
      }).length;

      let neededOffs = emp.weeklyOffPerWeek - existingOffs;
      if (neededOffs <= 0) continue;

      const workCandidates = wkDates.filter(
        (d) => entryMap.get(`${emp.id}::${d}`)?.state === "WORK"
      );

      // Score each candidate day for placing a weekly off
      const scored = workCandidates.map((d) => {
        const { wd, allClosed, coverable, simulatedReservations } = evaluateDayOff(d);
        const hasBackupReservation = (reservedBackupLoad.get(`${emp.id}::${d}`) ?? 0) > 0;

        // Check streak impact: avoid > maxConsecutiveDays
        const dIdx = days.indexOf(d);
        let streakBefore = 0;
        for (let i = dIdx - 1; i >= 0; i--) {
          if (entryMap.get(`${emp.id}::${days[i]}`)?.state === "WORK") streakBefore++;
          else break;
        }
        let streakAfter = 0;
        for (let i = dIdx + 1; i < days.length; i++) {
          if (entryMap.get(`${emp.id}::${days[i]}`)?.state === "WORK") streakAfter++;
          else break;
        }
        const breaksStreak = streakBefore > emp.maxConsecutiveDays || streakAfter > emp.maxConsecutiveDays;

        let score = 0;
        if (hasBackupReservation) score -= 2000;
        if (allClosed) score += 1000;
        else if (coverable) score += 500;
        if (!breaksStreak) score += 400;
        // Prefer splitting long streaks near the middle
        score -= Math.abs(streakBefore - streakAfter) * 5;
        if (preferred.includes(wd)) score += 100;
        if (wd === 0) score += 20;

        return { d, score, allClosed, coverable, simulatedReservations };
      });

      const allowed = scored.filter((c) => c.allClosed || c.coverable);
      allowed.sort((a, b) => b.score - a.score);

      for (const cand of allowed) {
        if (neededOffs <= 0) break;
        const ent = entryMap.get(`${emp.id}::${cand.d}`)!;
        if (ent.isLocked) continue;
        ent.state = "WEEKLY_OFF";
        for (const r of cand.simulatedReservations) {
          reservedBackupLoad.set(
            r.key,
            (reservedBackupLoad.get(r.key) ?? 0) + r.load
          );
        }
        neededOffs--;
      }
    }

    // Consecutive-days guard (handles partial end-of-month weeks & holiday-to-Sunday gaps)
    let streak = 0;
    for (let i = 0; i < days.length; i++) {
      const d = days[i];
      const ent = entryMap.get(`${emp.id}::${d}`)!;
      if (ent.state === "WORK") {
        streak++;
        if (streak > emp.maxConsecutiveDays) {
          // Pick the best allowed day in [i - maxConsecutiveDays + 1 .. i] to convert to WEEKLY_OFF
          let bestIdx = -1;
          let bestScore = -99999;
          let bestReservations: Array<{ key: string; load: number }> = [];
          for (let j = Math.max(0, i - emp.maxConsecutiveDays + 1); j <= i; j++) {
            const candD = days[j];
            const candEnt = entryMap.get(`${emp.id}::${candD}`)!;
            if (candEnt.isLocked || candEnt.state !== "WORK") continue;
            const { wd, allClosed, coverable, simulatedReservations } = evaluateDayOff(candD);
            if (!allClosed && !coverable) continue;
            const res = (reservedBackupLoad.get(`${emp.id}::${candD}`) ?? 0) > 0;
            const sc = (allClosed ? 1000 : 500) + (res ? -2000 : 0) + (preferred.includes(wd) ? 100 : 0);
            if (sc > bestScore) {
              bestScore = sc;
              bestIdx = j;
              bestReservations = simulatedReservations;
            }
          }
          if (bestIdx >= 0) {
            const chosenEnt = entryMap.get(`${emp.id}::${days[bestIdx]}`)!;
            chosenEnt.state = "WEEKLY_OFF";
            for (const r of bestReservations) {
              reservedBackupLoad.set(
                r.key,
                (reservedBackupLoad.get(r.key) ?? 0) + r.load
              );
            }
            streak = i - bestIdx;
          }
        }
      } else {
        streak = 0;
      }
    }
  }

  // 5. Daily allocation pass
  const workDaysCount = new Map<string, number>();
  for (const emp of activeEmployees) workDaysCount.set(emp.id, 0);

  const tryAllocate = (
    emp: EngineEmployee,
    d: string,
    bp: EngineBrandProcess,
    loadUnits: number
  ): boolean => {
    const ent = entryMap.get(`${emp.id}::${d}`);
    if (!ent || ent.state !== "WORK") return false;
    if (ent.allocations.some((a) => a.brandProcessId === bp.id)) return true;

    const currentLoad = ent.allocations.reduce((s, a) => s + a.loadUnits, 0);
    if (currentLoad + loadUnits > 1.0 + EPSILON) return false;

    if (
      !isShiftGroupCompatible(ent.allocations, {
        shiftGroupId: bp.shiftGroupId,
        shiftStart: bp.shiftStart,
        shiftEnd: bp.shiftEnd,
      })
    ) {
      return false;
    }

    const alloc: RosterAllocationData = {
      brandProcessId: bp.id,
      brandName: bp.brandName,
      brandCode: bp.brandCode,
      processCode: bp.processCode,
      shiftGroupId: bp.shiftGroupId,
      shiftStart: bp.shiftStart,
      shiftEnd: bp.shiftEnd,
      loadUnits,
    };
    ent.allocations.push(alloc);
    return true;
  };

  for (const d of days) {
    // Pass 5a: Allocate PRIMARY and SHARED assignments on open brand-processes
    for (const roleTier of ["PRIMARY", "SHARED", "BACKUP"] as const) {
      for (const bp of input.brandProcesses) {
        const dem = demandMap.get(`${bp.id}::${d}`);
        if (!dem?.isOpen || dem.required === 0) continue;

        const currentAllocated = activeEmployees.filter((emp) =>
          entryMap
            .get(`${emp.id}::${d}`)
            ?.allocations.some((a) => a.brandProcessId === bp.id)
        ).length;

        if (currentAllocated >= dem.required && roleTier === "BACKUP") continue;

        const candidates = input.assignments
          .filter(
            (a) =>
              a.brandProcessId === bp.id &&
              a.role === roleTier &&
              isDateInRange(d, a.validFrom, a.validTo)
          )
          .map((a) => ({
            asg: a,
            emp: activeEmployees.find((e) => e.id === a.employeeId),
          }))
          .filter((x): x is { asg: EngineAssignment; emp: EngineEmployee } => Boolean(x.emp))
          .sort(
            (a, b) =>
              (workDaysCount.get(a.emp.id) ?? 0) -
              (workDaysCount.get(b.emp.id) ?? 0)
          );

        let filled = currentAllocated;
        for (const { asg, emp } of candidates) {
          if (roleTier === "BACKUP" && filled >= dem.required) break;
          // For SHARED, only allocate up to required unless extra is harmless? Allocate up to required!
          if (roleTier === "SHARED" && filled >= dem.required) break;
          if (tryAllocate(emp, d, bp, asg.loadUnits)) {
            filled++;
            workDaysCount.set(emp.id, (workDaysCount.get(emp.id) ?? 0) + 1);
          }
        }
      }
    }
  }

  // 6. Collect all entries & run independent validator
  const entries = Array.from(entryMap.values());
  const validation = validateRoster(input, entries);

  const coveredSlots = validation.coverageResults.filter(
    (c) => c.status === "COVERED" || c.status === "OVERSTAFFED"
  ).length;
  const totalRequiredSlots = validation.coverageResults.filter(
    (c) => c.required > 0
  ).length;

  return {
    entries,
    validation,
    summary: {
      totalEmployees: activeEmployees.length,
      totalDays: days.length,
      coveredSlots,
      totalRequiredSlots,
      criticalConflicts: validation.criticalCount,
      warningConflicts: validation.warningCount,
      softConflicts: validation.softCount,
      durationMs: Date.now() - startMs,
    },
  };
}
