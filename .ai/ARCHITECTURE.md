# ARCHITECTURE.md

> **Status (2026-12-04):** Phase 2 Complete Locally — React + Vite + Tailwind CSS Admin Panel (`src/`) + Node.js + Express API (`server/`) + Supabase PostgreSQL/Auth/Storage (`database_setup.sql` & `supabase/migrations/`).

## 1. Frontend Architecture (`src/`)
- **Stack:** React 19 + Vite 7 + JavaScript (ES Modules) + Tailwind CSS 3.4 + React Router 7 + Lucide Icons.
- **Dev Proxy & API Client:** `vite.config.js` proxies `/api/*` -> `http://127.0.0.1:5000`; `src/lib/api.js` sends Bearer JWT from the active Supabase session to `/api/v1/*`.
- **Admin Shell & Pages (18 pages total):**
  - Core/Step 5 pages (`DashboardPage`, `ProductsPage`, `CategoriesPage`, `SuppliersPage`, `InventoryPage`, `OrdersPage`, `CustomersPage`, `CouponsPage`, `TaxPage`, `BannersPage`, `RolesPage`, `SettingsPage`, `LogsPage`, `LoginPage`, `AccessGatePage`) use Supabase RLS directly or RPCs (`bootstrap_first_owner`, `adjust_inventory_stock`, `update_order_status`, `record_activity_log`).
  - Phase 2 Express-backed pages (`PaymentsPage`, `ReturnsPage`, `ReportsPage`) call `/api/v1/admin/*` endpoints.

## 2. Backend Architecture (`server/`)
- **Stack:** Node.js + Express (`server/index.js`, `server/app.js`) with `helmet`, `cors`, `express-rate-limit`, `X-Request-Id`, Zod validation, `AppError` hierarchy, and `{ ok, data, error, meta }` JSON envelopes.
- **Auth & RBAC Middleware (`server/middleware/auth.js`):** `requireAuth` verifies Supabase JWTs via `supabase.auth.getUser(token)` and attaches an RLS-scoped Supabase client; `requireAdminPermission(code)` enforces permissions via `has_admin_permission` RPC on the server.
- **Implemented `/api/v1` Routes:**
  - `GET /api/v1/health`, `GET /api/v1/health/db`
  - `GET /api/v1/auth/me`
  - `GET /api/v1/admin/payments`, `POST /api/v1/admin/payments/refunds`, `PATCH /api/v1/admin/payments/refunds/:id`
  - `GET /api/v1/admin/returns`, `PATCH /api/v1/admin/returns/requests/:id`, `PATCH /api/v1/admin/returns/cancellations/:id`
  - `GET /api/v1/admin/reports`

## 3. Architectural Invariants
1. **Language:** JavaScript (ES Modules) across `src/` and `server/` + Zod runtime validation.
2. **Money:** Integer minor units (`bigint` paise, INR default); formatted to `₹` at UI display boundaries only.
3. **Defense in Depth:** Express middleware + PostgreSQL RLS (`SECURITY DEFINER` permission checks) on all 36 tables.
4. **No Fake Data & No Premature Integrations:** No live Razorpay capture, no courier API calls, and no fabricated sales/GST/shipping values in Phase 2.
