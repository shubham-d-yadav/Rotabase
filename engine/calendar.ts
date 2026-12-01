import {
  EngineBrandProcess,
  EngineCoverageRequirement,
  EngineHoliday,
  EngineOperatingDayRule,
} from "./types";

/** Returns all YYYY-MM-DD dates in a YYYY-MM month. */
export function getMonthDates(month: string): string[] {
  const [yStr, mStr] = month.split("-");
  const year = Number(yStr);
  const m = Number(mStr);
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const res: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    res.push(`${yStr}-${mStr.padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return res;
}

/** Returns 0 (Sunday) .. 6 (Saturday) for YYYY-MM-DD in UTC. */
export function getWeekday(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Returns ISO week key YYYY-Www for grouping weekly offs. */
export function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function isDateInRange(
  dateStr: string,
  validFrom: string,
  validTo: string | null
): boolean {
  if (dateStr < validFrom) return false;
  if (validTo !== null && dateStr > validTo) return false;
  return true;
}

export function isHolidayForBrand(
  dateStr: string,
  brandId: string,
  holidays: EngineHoliday[]
): EngineHoliday | undefined {
  return holidays.find(
    (h) => h.date === dateStr && (h.scopeBrandId === null || h.scopeBrandId === brandId)
  );
}

/** Determines whether a brand_process is open on a given date. */
export function isOperatingDay(
  bp: EngineBrandProcess,
  dateStr: string,
  dayRules: EngineOperatingDayRule[],
  holidays: EngineHoliday[]
): boolean {
  if (!isDateInRange(dateStr, bp.validFrom, bp.validTo)) return false;

  const wd = getWeekday(dateStr);
  const bpRules = dayRules.filter((r) => r.brandProcessId === bp.id);

  // Override precedence: date > range > weekday
  const dateRule = bpRules.find(
    (r) => r.ruleType === "date" && r.dateFrom === dateStr
  );
  if (dateRule) return dateRule.isOperating;

  const rangeRule = bpRules.find(
    (r) =>
      r.ruleType === "range" &&
      r.dateFrom !== null &&
      r.dateTo !== null &&
      dateStr >= r.dateFrom &&
      dateStr <= r.dateTo
  );
  if (rangeRule) return rangeRule.isOperating;

  const wdRule = bpRules.find(
    (r) => r.ruleType === "weekday" && r.weekday === wd
  );
  if (wdRule) return wdRule.isOperating;

  const hol = isHolidayForBrand(dateStr, bp.brandId, holidays);

  switch (bp.calendarMode) {
    case "ALL_365":
      return true;
    case "DAILY_EXCEPT_HOLIDAYS":
      return !hol;
    case "EXCEPT_SUNDAYS_AND_HOLIDAYS":
      return wd !== 0 && !hol;
  }
}

/** Resolves required headcount on a date. Highest specificity wins: date > range > holiday > weekday > default. */
export function resolveDemand(
  bp: EngineBrandProcess,
  dateStr: string,
  dayRules: EngineOperatingDayRule[],
  coverageReqs: EngineCoverageRequirement[],
  holidays: EngineHoliday[]
): { isOpen: boolean; required: number } {
  const isOpen = isOperatingDay(bp, dateStr, dayRules, holidays);
  if (!isOpen) return { isOpen: false, required: 0 };

  const activeReqs = coverageReqs.filter(
    (c) => c.brandProcessId === bp.id && isDateInRange(dateStr, c.validFrom, c.validTo)
  );

  const dateMatch = activeReqs.find(
    (c) => c.daySelector === "date" && c.dateFrom === dateStr
  );
  if (dateMatch) return { isOpen: true, required: dateMatch.minStaff };

  const rangeMatch = activeReqs.find(
    (c) =>
      c.daySelector === "range" &&
      c.dateFrom !== null &&
      c.dateTo !== null &&
      dateStr >= c.dateFrom &&
      dateStr <= c.dateTo
  );
  if (rangeMatch) return { isOpen: true, required: rangeMatch.minStaff };

  const hol = isHolidayForBrand(dateStr, bp.brandId, holidays);
  if (hol) {
    const holMatch = activeReqs.find((c) => c.daySelector === "holiday");
    if (holMatch) return { isOpen: true, required: holMatch.minStaff };
  }

  const wd = getWeekday(dateStr);
  const wdMatch = activeReqs.find(
    (c) => c.daySelector === "weekday" && c.weekday === wd
  );
  if (wdMatch) return { isOpen: true, required: wdMatch.minStaff };

  return { isOpen: true, required: bp.defaultMinStaff };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Normalizes shift intervals (including overnight shifts) and checks overlap. */
export function shiftsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const aS = toMinutes(aStart);
  let aE = toMinutes(aEnd);
  if (aE <= aS) aE += 1440;

  const bS = toMinutes(bStart);
  let bE = toMinutes(bEnd);
  if (bE <= bS) bE += 1440;

  // Check both same-day and shifted by +/- 1440 for overnight boundary
  const overlaps = (s1: number, e1: number, s2: number, e2: number) =>
    s1 < e2 && s2 < e1;

  return (
    overlaps(aS, aE, bS, bE) ||
    overlaps(aS + 1440, aE + 1440, bS, bE) ||
    overlaps(aS, aE, bS + 1440, bE + 1440)
  );
}

/** Checks if a candidate shift can be added to existing allocations on a day without distinct shift-group overlap. */
export function isShiftGroupCompatible(
  existing: Array<{ shiftGroupId: string; shiftStart: string; shiftEnd: string }>,
  candidate: { shiftGroupId: string; shiftStart: string; shiftEnd: string }
): boolean {
  for (const ex of existing) {
    if (ex.shiftGroupId === candidate.shiftGroupId) continue; // Same combined work block
    if (shiftsOverlap(ex.shiftStart, ex.shiftEnd, candidate.shiftStart, candidate.shiftEnd)) {
      return false;
    }
  }
  return true;
}
