# Rotabase — Implementation Plan

- [x] Phase 1: Workspace, Next.js + TypeScript scaffold, docs (`PLAN.md`, `ARCHITECTURE.md`, `docs/ASSUMPTIONS.md`), `.env.example`, health route
- [ ] Phase 2: PostgreSQL schema (Drizzle `pg-core`), migrations, deterministic seed (32 employees, 4 pods, 20 brands, 4 processes, Dec 2026 & Jan 2027)
- [ ] Phase 3: Pure TypeScript scheduling engine (`/engine`) & independent validator (`/engine/validator`) + unit/property/scenario tests
- [ ] Phase 4: Backend APIs (`/app/api/*`), Zod validation, Auth (manager/viewer), optimistic concurrency (`If-Match`), transactions, audit log
- [ ] Phase 5: Rotabase design system, app shell, command palette, login, Operations Overview
- [ ] Phase 6: Monthly Roster grid (5 views: Company, Pod, Brand, Process, Employee), coverage strip, keyboard ARIA grid, mobile day-list
- [ ] Phase 7: Conflict Center & Change Impact (ranked backups, capacity checks, proposals)
- [ ] Phase 8: Manual edit preview, child versioning, cell locking, incremental regeneration with diff, Versions & Publish gate, CSV export, dynamic configuration UI
- [ ] Phase 9: Full Vitest + Playwright E2E suite (10 mandatory scenarios), axe accessibility, responsive checks, security audit, `TESTING.md`
- [ ] Phase 10: Production build verification, `README.md` (with 8 answers & approach note), demo script
