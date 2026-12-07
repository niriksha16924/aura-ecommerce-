# BUGS_AND_ISSUES.md

## Open Environmental & Verification Items (2026-12-04)

### 1. Live Supabase Schema Not Yet Applied (`PGRST202`)
- **Observed:** `GET /api/v1/health/db` confirmed `qcmswnpqlyvddnkuqwgt.supabase.co` is reachable (`Auth health HTTP 200`), while `public.has_any_active_owner` returned `PGRST202`.
- **Impact:** Live Admin login, bootstrap, CRUD, RLS, and Storage uploads require the owner to run `database_setup.sql` in Supabase Dashboard → SQL Editor first.
- **Status:** Open (awaiting manual owner SQL execution).

### 2. Git Missing from PATH & No Repository Initialized
- **Observed:** `git` is not in `PATH` and `.git/` does not exist in `C:\e commerce`.
- **Status:** Open (requires owner to install Git for Windows and run `git init`).

## Resolved Issues (2026-12-04)
- **Fixed (`OrdersPage.jsx`):** Now fetches `refunds` alongside `payments` and `shipments` and renders Payments, Refunds, and Shipments inside the Order Detail modal.
- **Fixed (`SettingsPage.jsx`):** Added inputs and persistence for `support_hours`, `business_description`, `shipping_policy_note`, `return_policy_note`, `privacy_policy_note`, and `terms_note`.
- **Fixed (`AdminLayout.jsx` & Lint Warnings):** Extracted `SidebarContent` outside `AdminLayout` and removed 3 unused Lucide icon imports (`CustomersPage.jsx`, `DashboardPage.jsx`, `OrdersPage.jsx`). `npm run lint` now passes with 0 errors and 0 warnings.
