# Rotabase: Smart Roster Management System

A deterministic workforce scheduling and operations management application built for multi-brand D2C customer experience and operations teams.

- Live Application: https://rotabase.vercel.app/
- Source Repository: https://github.com/shubham-d-yadav/Rotabase

## 1. Project Overview

Rotabase helps operations managers plan, generate, validate, and publish monthly employee schedules across multiple D2C brands, operational processes, and pods. Instead of treating rostering as a visual calendar exercise, the system models brand-level staffing demand separately from employee availability, enforces daily workload and shift-group constraints, flags unresolved conflicts explicitly, and blocks publishing until critical violations are resolved.

## 2. The Operational Problem

A D2C operations team managing 30 or more employees across dozens of client accounts faces uneven staffing structures and conflicting schedules:

- Most brands (roughly 80%) rely on a single dedicated employee who handles all processes for that account, leaving zero slack when that person is off.
- Remaining brands use two or three employees split across different processes or sharing high-volume queues.
- Different processes within the same brand can follow different operating calendars: some require 365-day coverage, some close on public holidays, and others close on Sundays and public holidays.
- Employees have their own weekly-off rules, planned leaves, earned comp-offs, availability windows, and daily workload limits across multiple brands.

When scheduling is done manually in spreadsheets, assigning a weekly off or approving a leave for one employee can silently leave a client brand uncovered or overload a colleague past their daily capacity.

## 3. How Rotabase Approaches the Problem

Rotabase separates business demand from individual availability and treats roster creation as a constrained allocation and validation pipeline:

- **Brand-process demand unit:** Demand is defined per `(brand, process)` pair rather than per brand, because Customer Support (`CS`) and Non-Delivery Report management (`NDR`) on the same brand often run on different calendars and shifts.
- **Eligibility vs. booked load:** Assignment records (`PRIMARY`, `SHARED`, `BACKUP`) express who is eligible to cover a process and what fraction of a workday (`load_units`) it consumes. Load is summed only across actual scheduled allocations on a given date, not across static eligibility rows.
- **Independent validation:** The generator does not certify its own output. A separate validator in `engine/validator.ts` recomputes coverage, capacity, shift overlap, weekly offs, and consecutive working days from the raw persisted roster entries.

## 4. Core Capabilities

- **Team, Pod, Brand, and Process Administration:** Manage employees, operational pods with pod leads, brands, processes (`CS`, `ACC`, `RET`, `NDR`), operating calendars, custom day rules, minimum staffing overrides, and employee assignments through the UI without code changes.
- **Configurable Calendars and Availability:** Support `ALL_365`, `DAILY_EXCEPT_HOLIDAYS`, and `EXCEPT_SUNDAYS_AND_HOLIDAYS` per brand-process alongside global or brand-scoped holidays, employee weekly-off rules, weekday availability windows, planned leaves, and comp-offs.
- **Five Roster Perspectives:** Inspect the same schedule from Company, Pod, Brand, Process, and Employee views with keyboard-accessible navigation, letter-plus-color state badges, filters, and a cell detail drawer.
- **Conflict Center:** Classify and group issues by severity (`CRITICAL`, `WARNING`, `SOFT`, `INFO`), brand, process, or date with plain-language explanations.
- **Change Impact Analysis:** Simulate leave or unavailability changes before committing them, inspect before/after coverage, review capacity-checked and shift-checked backup candidates, and run incremental regeneration that preserves locked cells.
- **Versioned Publishing and Exports:** Track immutable roster versions (`parent_version_id`), compare diffs between versions, view the operations audit trail, export CSV, Monthly PDF (Landscape A3), and Weekly PDF (Landscape A4), and enforce a transactional publish gate.

## 5. System Design and Data Model

The application is structured in three layers so scheduling rules remain testable and independent of HTTP or database code:

```text
Browser UI (Next.js App Router, React 19)
  -> API Route Handlers (/app/api/*): session auth, role checks, origin checks, Zod validation
    -> Service Layer (/services/roster-service.ts): loads DB state, manages atomic transactions
      -> Pure Scheduling Engine (/engine/*): zero DB or framework imports
      -> Independent Validator (/engine/validator.ts): recomputes all constraints from raw entries
    -> PostgreSQL (/db/* via Drizzle ORM): PGlite locally, Neon Postgres in production
```

Key relational entities in [db/schema.ts](db/schema.ts):

- `pods` and `employees`: Each employee belongs to a pod (`employee_pod_history` tracks effective-dated pod changes) and carries `weekly_off_per_week`, `max_consecutive_days`, `works_as_lead`, `joined_on`, and `left_on`.
- `brands`, `processes`, and `brand_processes`: Each `brand_processes` row links a brand and process with `calendar_mode`, `shift_start`, `shift_end`, `shift_group_id`, `default_min_staff`, `valid_from`, and `valid_to`.
- `operating_day_rules` and `coverage_requirements`: Override operating status or minimum headcount by weekday, date, date range, or holiday.
- `assignments`: Links an `employee_id` to a `brand_process_id` with `role` (`PRIMARY`, `SHARED`, `BACKUP`), `load_units`, and effective dates (`valid_from`, `valid_to`).
- `holidays`, `availability_rules`, `weekly_off_rules`, `leave_requests`, `comp_offs`: Model global or brand-scoped holidays (enforced unique via `holidays_date_scope_uidx`) and employee time-off constraints.
- `rosters`, `roster_versions`, `roster_entries`, `roster_allocations`, `coverage_results`, `conflicts`, `approvals`, `change_log`: Store immutable schedule snapshots, validation outcomes, and audit records. Denormalized snapshot columns on `roster_allocations` (`brand_name`, `brand_code`, `process_code`, `shift_group_id`, `shift_start`, `shift_end`) ensure historical versions remain accurate if master data changes later.

Further design assumptions are documented in [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

## 6. Scheduling Engine and Constraint Handling

The deterministic engine in [engine/generator.ts](engine/generator.ts) builds a monthly roster (`generateRoster`) in ordered passes:

1. **Calendar and demand resolution ([engine/calendar.ts](engine/calendar.ts)):** For every date in the target month and active `brand_process`, resolve whether the process is open and its required headcount.
2. **Employee blocked-day pass:** Mark inactive/outside-employment dates as `UNAVAILABLE`, approved leaves as `LEAVE`, approved/redeemed comp-offs as `COMP_OFF`, availability-rule blocks as `UNAVAILABLE`, and dates where all primary/shared assignments are closed due to a holiday (or Sunday for `EXCEPT_SUNDAYS_AND_HOLIDAYS`) as `HOLIDAY` or `WEEKLY_OFF`.
3. **Weekly-off placement (`evaluateDayOff`):** Process constrained employees first (single-resource primary owners before shared/backup staff). For each ISO week with at least 5 days in the month, days where the employee is the sole available eligible person for an open process are treated as forbidden for `WEEKLY_OFF`. Among allowed days (closed days or days coverable by a colleague/backup within `1.0` daily load), the engine scores candidates by streak balance and preferred weekday. A consecutive-days guard then breaks streaks exceeding `max_consecutive_days` using the same `evaluateDayOff` check.
4. **Daily allocation pass:** On open days, assign eligible `WORK` staff in priority order `PRIMARY -> SHARED -> BACKUP`, checking remaining capacity (`currentLoad + loadUnits <= 1.0`) and shift-group compatibility (`isShiftGroupCompatible` in `engine/calendar.ts`, which normalizes overnight intervals across midnight and permits multiple processes in the same `shift_group_id` while blocking overlapping distinct shift groups).
5. **Bounded repair and incremental regeneration:** Attempt bounded single-day swaps to resolve remaining gaps, and support `regenerateIncremental` to recompute only affected or unlocked cells while preserving locked entries byte-for-byte.
6. **Independent validation ([engine/validator.ts](engine/validator.ts)):** Recompute every entry and `(brand_process, date)` slot from scratch. If no allowed weekly-off day exists in a week, the validator emits `WEEKLY_OFF_UNPLACEABLE` (`CRITICAL`) instead of silently dropping client coverage.

## 7. Conflict Detection and Change Impact

The validator separates hard operational violations from soft preference notices:

- **Critical hard conflicts:** `NO_COVER_FOR_WEEKLY_OFF`, `WEEKLY_OFF_UNPLACEABLE`, `WEEKLY_OFF_MISSING`, `LEAVE_COVERAGE_GAP`, `NO_AVAILABLE_ELIGIBLE`, `INSUFFICIENT_STAFF`, `WEEKLY_OFF_COVERAGE_CONFLICT`, `CAPACITY_EXCEEDED`, `OVERLAP_ALLOCATION`, `MAX_CONSECUTIVE_DAYS`, and `LEAVE_VIOLATION`.
- **Soft notices:** `PREFERENCE_VIOLATED` when mandatory client coverage overrides an employee's preferred weekly-off weekday.

In [engine/impact.ts](engine/impact.ts), `analyzeImpact` simulates a leave or unavailability range against an existing roster version without mutating it. It identifies every affected `(date, brand, process)` slot, computes before/after coverage counts, and calls `rankBackupsForGap` to rank eligible replacements with explicit pass/reject reasons covering availability (`WORK`), role (`BACKUP` / `SHARED`), remaining capacity (`current + required <= 1.00`), and shift-group compatibility. Managers can preview the proposed incremental regeneration and apply it as a new immutable version.

## 8. Roster Views and Publishing Workflow

- **Five Roster Views (`/roster`):** `GET /api/versions/[vid]/views/[kind]` serves Company, Pod, Brand, Process, and Employee perspectives alongside a daily coverage strip.
- **Manual Edits with Optimistic Locking:** `PATCH /api/versions/[vid]/entries` requires an `If-Match` version header (returning `409 Conflict` on stale edits), applies overrides inside a transaction, re-runs `validateRoster`, and persists a new child version.
- **Strict Publish Gate (`/versions`):** `POST /api/versions/[vid]/publish` re-runs the independent validator inside an atomic transaction and returns `422 Unprocessable Entity` if any `CRITICAL` conflict remains open.
- **Exports:** Rosters can be exported as CSV (`/api/versions/[vid]/export?format=csv`), Monthly PDF (Landscape A3), and Weekly PDF (Landscape A4).

## 9. Technology Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5.8
- **Styling:** Tailwind CSS v4, Lucide icons
- **Database and ORM:** Drizzle ORM with PostgreSQL (`@electric-sql/pglite` for local development/tests, `pg` / Neon Postgres for production)
- **Validation and Auth:** Zod, HMAC-signed HTTP-only session cookies (`AUTH_SECRET`), `bcryptjs`, origin/header checks (`checkOrigin` + `x-requested-with: rotabase`)
- **PDF Export:** `jspdf` and `jspdf-autotable`
- **Testing:** Vitest (unit, engine, and API integration tests) and Playwright + `@axe-core/playwright` (E2E and accessibility)

## 10. Local Setup and Installation

```bash
git clone https://github.com/shubham-d-yadav/Rotabase.git
cd Rotabase
npm install
```

## 11. Environment Configuration

Copy `.env.example` to `.env` and fill in your local values:

```bash
cp .env.example .env
```

Variables defined in [.env.example](.env.example):

- `DATABASE_URL`: Set to `pglite://./.data/rotabase` for local embedded Postgres, or `postgresql://...` for Neon/Supabase.
- `AUTH_SECRET`: Session signing secret (minimum 32 random characters in production).
- `AUTH_URL`: Base URL of the running app (for example `http://localhost:3000`).
- `DEMO_MANAGER_EMAIL` and `DEMO_MANAGER_PASSWORD`: Operations manager login credentials.
- `DEMO_VIEWER_EMAIL` and `DEMO_VIEWER_PASSWORD`: Read-only viewer login credentials.
- `ENABLE_DEMO_MANAGER_LOGIN`: Enables quick demo sign-in buttons on `/login` (`true` or `false`).

## 12. Database Setup and Seeding

For local development (PGlite):

```bash
npm run db:reset
```

For production (Neon Postgres), run the transactional migration (which also deduplicates any legacy holiday rows before creating `holidays_date_scope_uidx`) and the idempotent seed:

```bash
npm run db:migrate && npm run db:seed
```

The deterministic seed in [db/seed.ts](db/seed.ts) populates 32 employees (`E01` to `E24` core staff, `E25` to `E28` floaters, `E29` to `E32` pod leads), 4 pods, 20 brands (16 single-resource = 80%, 4 multi-employee = 20%), 4 processes, operating calendars, holidays, and demo leave requests.

## 13. Running the Application

Development server:

```bash
npm run dev
```

Production build and local production server:

```bash
npm run build
npm start
```

Open `http://localhost:3000` in your browser.

## 14. Testing and Verification

Available verification commands from `package.json`:

```bash
npm run lint        # ESLint check
npm run typecheck   # TypeScript compiler check (tsc --noEmit)
npm test            # Vitest unit, seed, engine, and API integration tests
npm run test:e2e    # Playwright E2E and Axe accessibility suite
npm run ci          # lint + typecheck + test
```

Production smoke verification script (`scripts/smoke.mjs`, zero external dependencies):

```bash
BASE_URL=https://rotabase.vercel.app npm run smoke
```

Note: When `.env` points to a remote Neon database, run `npm test` with `DATABASE_URL=pglite://./.data/rotabase` so database-heavy integration tests run locally without remote network latency.

## 15. Deployment Information

- **Vercel (Primary):** Deployed at https://rotabase.vercel.app/ using `next build` and Neon Postgres (`DATABASE_URL`). Set all variables from `.env.example` in Vercel Project Settings -> Environment Variables before deploying.
- **Render (Optional Blueprint):** [render.yaml](render.yaml) configures a Node web service (`npm ci && npm run build`, `npm start`, health check `/welcome`) with secret variables marked `sync: false`. `next start` reads Render's injected `PORT` automatically. After deployment, run `npm run db:migrate && npm run db:seed` against Neon and verify with `BASE_URL=https://<your-render-url> npm run smoke`.

## 16. Approach Note

Rotabase models workforce scheduling as a daily coverage problem across brand-process combinations. Each brand-process carries its own operating calendar, shift window, shift group, and minimum headcount, while employee availability is modelled separately through role assignments, weekly-off rules, planned leaves, comp-offs, and weekday blocks. Separating these two layers is essential because a client process may require Sunday or holiday coverage even when an assigned employee has a scheduled day off.

Scheduling is handled by a deterministic TypeScript engine with zero database or framework dependencies. Assignment rows represent eligibility rather than pre-booked load; capacity is enforced only on actual scheduled allocations so an employee's combined daily load never exceeds 1.0 and distinct shift groups cannot overlap. Days where an employee is the sole available resource for an open process are treated as forbidden for weekly-off placement, and impossible weeks emit an explicit critical conflict instead of dropping coverage.

Rather than letting the generator certify its own output, an independent validator recomputes every constraint from raw persisted allocations. For leave or availability changes, the impact analyzer calculates before/after gaps and ranks feasible replacements by remaining capacity and shift compatibility. I chose a rule-based deterministic engine over an external solver like CP-SAT for transparency, fast local execution, and straightforward debugging; a constraint solver can later sit behind the same engine interface if scale demands it. Automated allocation and validation support the manager, while leave approvals, manual overrides, and publishing remain human-controlled.

## 17. Assessment Questions and Answers

### 1. How did you model employees, brands, processes, pods, and their relationships?
Employees belong to operational pods (`pods`, `employees`), with `employee_pod_history` tracking pod membership over effective date ranges. Brands belong to pods, and each brand configures one or more `brand_processes` rows linking to `processes` (`CS`, `ACC`, `RET`, `NDR`). Each `brand_processes` row stores its own `calendar_mode`, `shift_start`, `shift_end`, `shift_group_id`, and `default_min_staff`, making `(brand, process)` the unit of operational demand. `operating_day_rules` and `coverage_requirements` allow weekday, date, range, or holiday overrides. `assignments` link employees to `brand_processes` with `role` (`PRIMARY`, `SHARED`, `BACKUP`), `load_units`, and effective dates (`valid_from`, `valid_to`).

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?
`generateRoster` in `engine/generator.ts` resolves daily demand per `brand_process`, builds each employee's blocked-day mask (employment dates, approved leaves, comp-offs, unavailability rules, and closed holidays), places weekly offs using `evaluateDayOff` (most-constrained employees first, forbidding days that would break sole-resource coverage, and guarding `max_consecutive_days`), allocates eligible working staff in `PRIMARY -> SHARED -> BACKUP` order within `<= 1.0` daily load and compatible shift groups, and runs a bounded repair pass. Afterward, `validateRoster` in `engine/validator.ts` independently recomputes all hard and soft constraints from the raw entries. Only the validator determines `FEASIBLE` vs. `PARTIAL`, and publishing re-runs the validator inside a database transaction.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?
Single-resource brands have zero slack on open operating days, so `evaluateDayOff` treats any day where the primary owner is the sole available eligible person as forbidden for `WEEKLY_OFF`. Weekly offs are placed only on closed days or on days where an assigned `BACKUP` floater has remaining capacity (`<= 1.0`). When no backup exists for a 7-day or 365-day single-resource process, the validator emits `WEEKLY_OFF_UNPLACEABLE` (`CRITICAL`) instead of dropping client coverage. In the deterministic seed, single-resource `B04 Zest Protein` is paired with floater `E25` (`BACKUP`) so baseline Dec 2026 and Jan 2027 rosters generate with 0 critical conflicts while keeping 16 of 20 brands (80%) single-resource. Multi-employee brands (such as `B17 Nordwave Apparel`) can cover absences using `SHARED` colleagues or `BACKUP` staff, provided actual daily load stays `<= 1.0`.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?
All open processes for that brand on the affected date become coverage gaps (`1 -> 0` or reduced staffing) with exact required vs. actual counts. `analyzeImpact` in `engine/impact.ts` identifies every impacted `(date, brand, process)` slot and `rankBackupsForGap` evaluates eligible replacements against availability (`WORK`), role eligibility, remaining daily capacity (`current + required <= 1.00`), and shift-group compatibility. For example, simulating a `2026-12-09` leave for `E01` flags `B01 Lumora Skincare` (`CS`, `ACC`, `NDR`) and ranks floater `E25` as `FEASIBLE` (`0.40 + 0.30 + 0.30 = 1.00`), whereas simulating `E05` on `2026-12-12` rejects `E07` because `0.80 + 0.40 = 1.20 > 1.00`. The manager reviews the proposal before applying incremental regeneration.

### 5. How does your system handle conflicting requirements or insufficient staffing?
Mandatory constraints (client coverage, approved leave, daily load `<= 1.0`, non-overlapping distinct shift groups, weekly-off entitlement, and max consecutive working days) strictly take priority over soft preferences (`PREFERENCE_VIOLATED`). Whenever a hard requirement cannot be satisfied, the engine and validator emit explicit `CRITICAL` records (`NO_COVER_FOR_WEEKLY_OFF`, `WEEKLY_OFF_UNPLACEABLE`, `LEAVE_COVERAGE_GAP`, `NO_AVAILABLE_ELIGIBLE`, `INSUFFICIENT_STAFF`, `CAPACITY_EXCEEDED`, `OVERLAP_ALLOCATION`) with plain-language explanations naming the affected brand, process, employee, and date. Publishing (`POST /api/versions/[vid]/publish`) returns `422` and blocks release while any `CRITICAL` conflict remains open.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?
Automated: daily demand resolution, blocked-day masking, weekly-off placement, `PRIMARY`/`SHARED`/`BACKUP` allocation, independent validation, leave impact simulation, backup candidate ranking, and diff computation. Human-controlled: approving or rejecting leave requests, editing individual roster cells, acknowledging warnings, configuring rules/assignments, and publishing roster versions. Staffing decisions directly affect client SLAs and employee workload, so the system provides verifiable options and blocks invalid releases while keeping accountability with the operations manager.

### 7. If the company doubled its team and brand count, what would you change about your solution?
First, move full-month generation and incremental regeneration out of synchronous HTTP requests into a background job queue with status polling so 60+ employee runs never risk serverless request timeouts. Second, partition independent operational pods during generation where cross-pod backups do not exist, while keeping global validation across shared floaters. Third, swap the heuristic repair pass behind the existing `/engine` interface for an exact constraint solver (such as OR-Tools CP-SAT) if cross-brand contention increases, and add row virtualization to the Monthly Roster grid UI.

### 8. If you had one additional week to work on this, what would you improve first?
First, add side-by-side comparison of multiple backup/swap proposals in Change Impact so managers can weigh trade-offs before regenerating. Second, add pod-lead sign-off notifications and workflow alerts when a published roster is amended by an incremental regeneration. Third, add multi-month fairness tracking for holiday work and weekend offs so consecutive months balance workload across floaters and primary owners.

## 18. Future Improvements

- Background job execution for large-scale roster generation and batch PDF exports.
- Multi-proposal comparison in Change Impact and automated comp-off redemption scheduling.
- Cross-month fairness metrics for weekend and public holiday distribution.
