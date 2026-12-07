# TESTING.md

## Testing Policy
- Never report a feature, integration, or test as passing without running it after the final edit and observing actual passing results.
- Clearly distinguish **static/unit tests**, **Express supertest API tests**, **live Supabase connectivity/schema checks**, and **manual browser QA**.

## Observed Test Results Log

### 2026-12-03 — Prior Session Automated Tests & Build
- `npm test`: 3 files, 11 tests passed; `npm run build` succeeded.

### 2026-12-04 — Phase 1 Verification
- `npm run lint`: PASS (0 errors, 3 warnings).
- `npm test`: PASS (4 files, 19 tests).
- `npm run build`: PASS.
- Live Express `/api/v1/health` & `/api/v1/health/db`: PASS (`qcmswnpqlyvddnkuqwgt.supabase.co` reachable, `schemaInitialized: false`).

### 2026-12-04 — Phase 2 Verification (After Final Code Edit)
- **Command:** `npm run lint` (`eslint .`)
  - **Result:** **PASS** — 0 errors, **0 warnings**.
- **Command:** `npm test` (`vitest run`)
  - **Result:** **PASS** — **5 test files passed (5), 25 tests passed (25)** in 17.78s:
    - `server/test/admin.api.test.js` (6/6): verified `403` permission blocks on `/admin/{payments,returns,reports}`, refund over-amount rejection (`400`), terminal refund transition block (`409`), return request review update + `record_activity_log` audit call, genuine `buildReportsSummary()` aggregation (`null` sales when 0 paid orders), and invalid date range rejection (`400`).
    - `server/test/api.test.js` (8/8): verified `/api/v1/health`, security headers, `/api/v1/health/db` states, `404`, `401`, `/api/v1/auth/me`, `403`, and `400 VALIDATION_ERROR`.
    - `src/test/schemaConsistency.test.js` (3/3): verified all 36 created public tables enable RLS, zero `USING (true)` / `WITH CHECK (true)`, zero `service_role` in `src/` or `.env.example`, sync with `0001_initial_schema.sql` + `0002_phase2_admin_workflows.sql`, and all `.from()`/`.rpc()` calls in `src/` & `server/` exist in `database_setup.sql`.
    - `src/test/formatters.test.js` (5/5) & `src/test/components.test.jsx` (3/3).
- **Command:** `npm run build` (`vite build`)
  - **Result:** **PASS** — 1,677 modules transformed, built in 16.64s (`dist/` updated).

## Unverified / Pending Owner Execution
- Executing `database_setup.sql` in Supabase Dashboard → SQL Editor and confirming `/api/v1/health/db` returns `"schemaInitialized": true`.
- Live end-to-end browser QA of Admin login, `bootstrap_first_owner`, RLS denial for non-admins, Storage uploads (`aura-media`), stock adjustments, and Admin CRUD.
