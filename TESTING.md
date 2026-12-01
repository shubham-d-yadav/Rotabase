# Rotabase — Test & Verification Report

## Automated Test Results (Vitest)
Command: `npm test` (runs against seeded PGlite PostgreSQL + pure `/engine`)

| Test ID | Scenario | Result | Notes |
|---|---|---|---|
| T-SEED | 32 employees, 4 pods, 20 brands (16/20 single-resource = 80%), shared & cross-brand | PASS | Deterministic seed verified |
| T-GEN | Dec 2026 generation `< 2s`, baseline invariant (only B04 has `NO_COVER_FOR_WEEKLY_OFF`) | PASS | 0 unexpected criticals across all 20 brands |
| Scenario 1 | Single-resource E01 leave 9 Dec → B01 CS/ACC/NDR uncovered; E25 ranked | PASS | All 3 processes & E25 capacity verified |
| Scenario 2 | One of three out (E05 leave Sat 12 Dec) → Nordwave CS 1/2, E07 rejected by capacity | PASS | `0.8 + 0.4 = 1.2 > 1.0` rejected |
| Scenario 3 & 5 | Cross-brand E23 + B01 25 Dec (CS/ACC open, NDR closed) + overnight shift overlap | PASS | Overnight `22:00-06:00` normalized |
| Scenario 10 | Incremental regeneration preserves locked & unaffected cells | PASS | Byte-identical locked cells verified |
| Validator | Independent validator catches manual capacity breach & distinct shift-group overlap | PASS | `CAPACITY_EXCEEDED` + `OVERLAP_ALLOCATION` |

## Build & Typecheck Verification
- `npm run typecheck`: PASS (`tsc --noEmit` exit code 0)
- `npm run build`: PASS (`next build` production bundle)
