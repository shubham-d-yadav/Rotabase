const MONTH_RE = /^\d{4}-\d{2}$/;

export function isValidMonth(val: string | null | undefined): val is string {
  if (typeof val !== "string" || !MONTH_RE.test(val)) return false;
  const month = Number(val.slice(5, 7));
  return month >= 1 && month <= 12;
}

/** Returns current YYYY-MM in Asia/Kolkata timezone. */
export function getCurrentKolkataMonth(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${y}-${m}`;
}

export function addMonths(ym: string, delta: number): string {
  if (!isValidMonth(ym)) return getCurrentKolkataMonth();
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Returns current month in Asia/Kolkata if availableMonths is omitted or includes it;
 * otherwise falls back to the latest month present in availableMonths.
 */
export function getDefaultMonth(availableMonths?: string[]): string {
  const current = getCurrentKolkataMonth();
  if (!availableMonths || availableMonths.length === 0) {
    return current;
  }
  const valid = availableMonths.filter((m) => isValidMonth(m));
  if (valid.length === 0) return current;
  if (valid.includes(current)) return current;
  return [...valid].sort((a, b) => b.localeCompare(a))[0];
}

/**
 * Merges months from the rosters table with the current Asia/Kolkata month
 * and the next 2 months, deduplicated and sorted ascending.
 */
export function getMonthOptions(rosterMonths: string[] = []): string[] {
  const current = getCurrentKolkataMonth();
  const set = new Set<string>([
    current,
    addMonths(current, 1),
    addMonths(current, 2),
  ]);
  for (const m of rosterMonths) {
    if (isValidMonth(m)) set.add(m);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getDefaultDateInMonth(month: string): string {
  const safe = isValidMonth(month) ? month : getCurrentKolkataMonth();
  return `${safe}-01`;
}
