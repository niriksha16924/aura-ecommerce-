# TASKS.md

> Status legend: `Not started` | `In progress` | `Blocked` | `Completed` | `Deferred`

## Phase 0 — Mandatory Initial Audit & Memory Reconciliation
- **Completed:** Full read-only audit and `.ai/` synchronization.

## Phase 1 — Project Setup and Architecture
- **Completed:** Node.js + Express backend (`server/`), security middleware (`helmet`, `cors`, `rateLimit`, Zod, JWT/RBAC auth), `/api/v1/health` + `/health/db` + `/auth/me`, `src/lib/api.js`, Vite `/api` proxy, ESLint 9, `supabase/migrations/`, and automated tests.
- **Blocked (Owner Action):** Execute `database_setup.sql` in Supabase Dashboard → SQL Editor; install Git for Windows and initialize `.git/`.

## Phase 2 — Complete Admin Panel
- **Completed (Code & Automated Tests):**
  - Auth/Bootstrap (`LoginPage.jsx`, `AccessGatePage.jsx`, `AuthContext.jsx`).
  - Dashboard (`DashboardPage.jsx`), Products/Attributes/Variants/Images (`ProductsPage.jsx`), Categories (`CategoriesPage.jsx`), Suppliers (`SuppliersPage.jsx`), Inventory & Ledger (`InventoryPage.jsx`), Customers (`CustomersPage.jsx`), Coupons (`CouponsPage.jsx`), Tax/GST Config (`TaxPage.jsx`), Banners (`BannersPage.jsx`), Roles & Permissions (`RolesPage.jsx`), Activity Logs (`LogsPage.jsx`).
  - Order details enhanced (`OrdersPage.jsx` renders `payments`, `refunds`, and `shipments`).
  - Settings enhanced (`SettingsPage.jsx` includes `support_hours`, `business_description`, and policy note fields).
  - Express APIs & UI for Payment Record & Refund Foundations (`PaymentsPage.jsx`, `/api/v1/admin/payments`), Return & Cancellation Requests (`ReturnsPage.jsx`, `/api/v1/admin/returns`), and Genuine Sales/Product/Inventory Reports (`ReportsPage.jsx`, `/api/v1/admin/reports`).
  - Migration `0002_phase2_admin_workflows.sql` + `database_setup.sql` Section 29B (`return_requests`, `cancellation_requests`, 5 new permissions).
  - Clean `npm run lint` (0 errors, 0 warnings), `npm test` (25/25 pass), and `npm run build`.
- **Blocked (Owner Action for Phase 2 Exit Gate):** Execute `database_setup.sql` in Supabase, bootstrap first Owner user, and verify live browser CRUD, Storage uploads, stock adjustment RPC, and RLS denial.

## Phase 3 — Customer Website
- **Not started:** Public storefront (`DESIGN.md` 11-section homepage), catalogue/search/filters/sorting, PDP, customer accounts, wishlist, cart, server-verified checkout, order history/tracking, cancellation/return requests, reviews, notifications, support, policy pages.
- **Deferred (until owner defines digital products & access/refund rules):** Digital product download/access fulfilment.

## Phase 4 — Staff Panel and Permissions
- **Blocked (awaiting owner-approved role names & permission matrix):** Separate staff interface, backend + RLS enforcement, activity tracking, authorization tests.

## Phase 5 — Payment Gateway, GST, Shipping and Business Settings
- **Blocked (awaiting Razorpay sandbox credentials, COD rules, courier provider, fixed shipping fee, and GST/invoice details):** Razorpay test-mode & webhooks, COD, courier integration, GST/invoices, full Business Settings.

## Phase 6 — Testing, Security and Deployment
- **Not started:** Full unit/API/DB/E2E/security/accessibility/performance QA, GitHub repo, Vercel frontend + Node backend + production Supabase deployment.
