# Rotabase — Smart Roster Management System

A deterministic workforce coverage and roster management application for D2C customer experience and operations teams managing multiple brands, processes, and operational pods.

## Features
- **Centralized Operational Database**: 32 employees, 4 pods with pod leads, 20 brands (16 single-resource / 80%, 4 multi-employee), 4 processes (`CS`, `ACC`, `RET`, `NDR`), operating calendars, coverage rules, holidays, leaves, and comp-offs.
- **Distinct Brand Operating Calendars vs Employee Schedules**: Supports `ALL_365`, `DAILY_EXCEPT_HOLIDAYS`, and `EXCEPT_SUNDAYS_AND_HOLIDAYS` per brand-process, independent of individual employee weekly-off rules and availability.
- **Deterministic Scheduling Engine (`/engine`)**: Pure TypeScript module (zero DB/framework imports) that resolves demand, places weekly offs (single-resource and most-constrained first), allocates `PRIMARY` → `SHARED` → `BACKUP` subject to `<= 1.0` daily capacity and non-overlapping distinct shift groups, and supports incremental regeneration preserving locked entries.
- **Independent Validator (`/engine/validator.ts`)**: Recomputes demand, eligibility, daily load, shift-group overlap, weekly-off entitlement, and consecutive working days from raw persisted allocations—never trusting generator summaries.
- **5 Stakeholder Views**: Company, Pod, Brand, Process, and Employee views with an ARIA keyboard-navigable grid, glyph+letter states (never color alone), and a collapsible daily coverage strip.
- **Conflict Center & Change Impact**: Plain-language conflict explanations, ranked backup recommendations with capacity/shift-group checks, live edit preview, immutable child versioning (`If-Match` optimistic concurrency), CSV export, and a strict publish gate that blocks publishing while any `CRITICAL` conflict remains open.

## Setup & Local Run

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment**:
   Copy `.env.example` to `.env` and set your credentials (`DEMO_MANAGER_PASSWORD`, `DEMO_VIEWER_PASSWORD`, `AUTH_SECRET`, and `DATABASE_URL`).
   - For local development without external Postgres/Docker, keep `DATABASE_URL=pglite://./.data/rotabase` (uses embedded PGlite PostgreSQL).
   - For production (Neon / Supabase), set `DATABASE_URL=postgresql://...`.
3. **Run migrations & deterministic seed**:
   ```bash
   npm run db:reset
   ```
   For production (Neon), run the transactional migration and idempotent seed:
   ```bash
   npm run db:migrate && npm run db:seed
   ```

## Deploy on Render (Optional Web Service)
A `render.yaml` Blueprint is included for deploying Rotabase as a Node Web Service on Render without affecting Vercel:
1. Connect the repository in Render (`New +` → `Blueprint`, or `Web Service` with Build Command `npm ci && npm run build`, Start Command `npm start`, Health Check Path `/welcome`).
2. Set the secret environment variables in the Render dashboard (`sync: false` in `render.yaml`): `DATABASE_URL` (Neon Postgres), `AUTH_SECRET` (32+ random chars), `DEMO_MANAGER_PASSWORD`, `DEMO_VIEWER_PASSWORD`, and `ENABLE_DEMO_MANAGER_LOGIN=true`.
3. `next start` reads Render's injected `PORT` automatically. After the service is live, run `npm run db:migrate && npm run db:seed` against your Neon `DATABASE_URL` and verify with `BASE_URL=https://<your-render-url> npm run smoke`.
4. **Start the app**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` and sign in with the credentials configured in `.env`.

## Testing
```bash
npm test        # Vitest unit, seed, and engine scenario tests
npm run typecheck
npm run build
BASE_URL=https://rotabase.vercel.app npm run smoke   # Production smoke check
```

## Approach Note (200–300 words)
The system treats roster planning as a daily coverage problem across brand-process combinations. Each brand-process has its own operating calendar, minimum staffing requirement, and shift window; employee availability is modelled separately through assignments, weekly offs, approved leave, comp-offs, and availability rules. This separation matters because a brand may operate on a Sunday while a particular employee is unavailable, or one process may close on a holiday while another process in the same brand remains open.

I use a deterministic TypeScript scheduling engine to resolve demand, place weekly offs, and allocate eligible employees. Assignment records express who is eligible to cover work; they are not treated as already-booked capacity. Capacity is checked on the actual proposed roster: an employee's scheduled load across all brands and processes must not exceed 1.0 for a day, and separate shift groups must not overlap. Multiple process allocations can share one explicitly declared combined shift group. Where constraints cannot be satisfied, the engine returns a draft with exact coverage numbers and the blocking reason rather than presenting an invalid roster as valid.

A separate validator recomputes coverage, availability, weekly-off rules, daily load, and shift conflicts from the saved roster allocations. This prevents the generator from being the sole judge of its own output. After a leave or availability change, the system identifies affected dates, brands, processes, and employees, ranks backups using eligibility and remaining capacity, and shows the resulting gaps before a manager accepts a change. Manual edits are previewed and revalidated. Rosters are versioned so changes can be compared and published states remain traceable. I chose rule-based scheduling for explainability and delivery speed; a constraint solver such as CP-SAT can be introduced later if measured complexity justifies it. The manager retains responsibility for approvals and publishing.

## Tell Us How You Think

1. **How did you model employees, brands, processes, pods, and their relationships?**
   Employees belong to a pod (`pods`, `employees`). A brand has `brand_processes`, each with its own calendar mode, shift window, `shift_group_id`, and `default_min_staff`, which is the unit of demand. An `assignments` row links an employee to a `brand_process` with a role (`PRIMARY`, `SHARED`, `BACKUP`) and `load_units`, with `valid_from`/`valid_to` effective dating so history is preserved.

2. **How does your system generate a roster and determine whether it satisfies the required constraints?**
   The engine resolves open days and required headcount per `brand_process`, builds each employee's blocked days (approved leave, comp-off, unavailability, fixed offs), places weekly offs on the least harmful days while guarding `max_consecutive_days`, allocates `PRIMARY` → `SHARED` → `BACKUP` subject to `<= 1.0` daily load and non-overlapping distinct shift groups, and then hands the raw entries to an independent validator (`engine/validator.ts`). Only the validator determines `FEASIBLE` vs `PARTIAL`.

3. **How did you handle the difference between single-resource brands and brands with multiple employees?**
   Single-resource brands have zero slack on open days, so days where an employee is the sole available eligible resource for an open process are treated as **forbidden** for weekly-off placement; weekly offs are placed only on closed days or days where a feasible `BACKUP` (floater) has remaining daily capacity. When no backup exists for a 7-day/365-day single-resource brand, the engine refuses to drop coverage and emits `WEEKLY_OFF_UNPLACEABLE` (`CRITICAL`) recommending a backup or comp-off. In the seed, single-resource `B04 Zest Protein` is paired with floater `E25` (`BACKUP`) so baseline Dec 2026 and Jan 2027 rosters generate with `0` critical conflicts and publish cleanly, while keeping 16/20 (80%) brands single-resource. Multi-employee brands can absorb an absence using colleagues or backups, but only if actual daily load stays `<= 1.0`.

4. **What happens when an employee manages all processes for a brand but is unavailable on a required working day?**
   All open processes for that brand on that date become coverage gaps with exact required vs actual counts. The Change Impact analyzer (`engine/impact.ts`) ranks eligible backups with remaining capacity and shift-group compatibility reasons (e.g., `E01` leave on `2026-12-09` flags `B01` CS/ACC/NDR and ranks `E25`), and waits for the manager to approve an incremental regeneration or assign a backup.

5. **How does your system handle conflicting requirements or insufficient staffing?**
   Hard constraints (coverage, approved leave, daily load `<= 1.0`, shift overlap, weekly-off entitlement, max consecutive days) always beat soft preferences (preferred weekly-off weekday). Unsatisfiable requirements are emitted as `CRITICAL` conflicts (`WEEKLY_OFF_UNPLACEABLE`, `NO_COVER_FOR_WEEKLY_OFF`, `INSUFFICIENT_STAFF`) with plain-language explanations and never silently dropped; publishing returns `422` while any `CRITICAL` conflict is open. Documented assumptions live in [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md).

6. **Which parts of the process did you automate, and which did you leave under human control? Why?**
   Automated: demand calculation, weekly-off placement, daily allocation, independent validation, impact analysis, and backup ranking. Human-controlled: approving leave, manual cell overrides, acknowledging warnings, and publishing rosters—because staffing decisions affect client SLAs and employee well-being.

7. **If the company doubled its team and brand count, what would you change about your solution?**
   Move roster generation to a background worker queue with job status polling, partition independent pods for parallel solving, optionally swap the allocation step behind a solver interface to OR-Tools CP-SAT for proven optimality, and virtualize the roster grid UI.

8. **If you had one additional week to work on this, what would you improve first?**
   Add multi-plan comparison (comparing alternative backup proposals side by side), pod-lead approval notifications, and fairness analytics tracking weekend/holiday distribution across months.
