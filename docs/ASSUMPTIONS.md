# Documented Assumptions (A1–A10)

| # | Gap in Assessment PDF | Assumption Implemented (Configurable in UI) |
|---|---|---|
| A1 | Exact deadline ("4 days") | Counted from email receipt; confirm with HR. |
| A2 | CC reads `talent@datastraw` vs `talent@datastraw.in` | Use `talent@datastraw.in`; confirm with HR. |
| A3 | "Incompatible shifts" mentioned without shift definitions | Each brand-process has `shift_start`, `shift_end`, and `shift_group_id`. Overnight intervals are normalized across midnight. Overlapping distinct shift groups for one employee on a date are a hard conflict (`OVERLAP_ALLOCATION`); multiple process allocations inside one shared `shift_group_id` form one combined work block. |
| A4 | Weekly-off entitlement not stated | Default 1 weekly off per ISO week per employee (`weekly_off_per_week`), configurable per employee. Days where the employee is the sole available eligible resource for an open brand-process are forbidden for weekly-off placement; if no allowed day exists in a week, `WEEKLY_OFF_UNPLACEABLE` (`CRITICAL`) is emitted instead of dropping coverage. Partial boundary ISO weeks at month start/end with `< 5` days in the target month (`wkDates.length < 5`) are skipped for mandatory weekly-off count so employees are not double-constrained across month boundaries; the `max_consecutive_days` (6-day) streak guard still prevents overwork across boundaries. |
| A5 | Max consecutive working days | Default 6 (`max_consecutive_days`), configurable per employee; violations emit `MAX_CONSECUTIVE_DAYS` (Critical). |
| A6 | Holiday work policy | Working on a public holiday or forced closed day earns a comp-off credit (`comp_offs` status `earned`). |
| A7 | Backup eligibility | Explicit eligibility via `assignments` (`PRIMARY`, `SHARED`, `BACKUP`). No employee covers a process they are not assigned to. Single-resource 365-day brands (including `B04 Zest Protein`) are paired with an eligible `BACKUP` floater (`E25`) so baseline rosters remain publishable while keeping 16/20 (80%) brands single-resource. |
| A8 | Pod lead scheduling | Rostered like other employees; excluded from brand coverage unless `works_as_lead = true` or explicitly assigned. |
| A9 | Capacity across brands | `load_units` is the fraction of daily capacity consumed by an actual `roster_allocations` row. Sum of actual scheduled `load_units` per employee/date must be `<= 1.0`. Eligibility/backup rows in `assignments` are NOT summed globally at DB write time. |
| A10 | Employee preferences | Preferred weekly-off weekdays and avoid-dates are soft constraints only; mandatory coverage always overrides preferences. |
