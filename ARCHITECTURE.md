# Rotabase Architecture

## High-Level Data Flow

```
Browser UI (Next.js App Router, React 19, Tailwind)
  │
  ▼  (HTTP JSON + Session Cookie + Origin Check)
API Route Handlers (/app/api/*) — Auth, Role Check, Zod Validation, Rate Limit
  │
  ▼
Service Layer (/services/*) — Loads DB rows, builds EngineInput, manages DB Transactions
  │
  ├──▶ Pure Scheduling Engine (/engine/*) — Zero DB/Framework imports
  │       1. Resolve brand-process operating calendars & demand
  │       2. Build employee availability & blocked masks
  │       3. Derive eligibility & check capacity/shift-group feasibility
  │       4. Place weekly offs (most-constrained / single-resource first)
  │       5. Allocate daily staff (PRIMARY -> SHARED -> BACKUP)
  │       6. Bounded repair loop (<= 200 iterations) + soft swaps
  │       7. Incremental regeneration preserving locked/unaffected entries
  │
  └──▶ Independent Validator (/engine/validator.ts) — Zero trust in generator
          Recomputes demand, eligibility, daily load <= 1.0, shift-group overlap,
          weekly-off entitlement, max consecutive days, and coverage from raw entries.
  │
  ▼  (Single Atomic DB Transaction)
PostgreSQL (/db/* via Drizzle ORM — PGlite locally, Neon/Postgres in production)
```

## Versioning & Transaction Boundaries
- **Immutable Versions**: Every generation, manual edit, incremental regeneration, or publish creates a new `roster_versions` row (`parent_version_id` links to prior version).
- **Optimistic Concurrency**: `PATCH /api/versions/:vid/entries` requires `If-Match` header matching the current version number; stale edits return `409 Conflict`.
- **Publish Gate**: `POST /api/versions/:vid/publish` re-runs the independent validator inside the transaction and returns `422 Unprocessable Entity` if any `CRITICAL` conflict exists.
- **Snapshots**: `roster_allocations` store brand/process names and codes at allocation time so later master-data edits never rewrite published history.
