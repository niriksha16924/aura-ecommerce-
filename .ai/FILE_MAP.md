# FILE_MAP.md

> Reflects the verified filesystem at `C:\e commerce` as of 2026-12-04 (Phase 2 local implementation complete).

```text
C:\e commerce\
├── .ai\                               # AI project memory & continuity docs (13 files)
├── .env                               # Local Supabase URL & publishable key (gitignored)
├── .env.example                       # Documented frontend (VITE_*) + backend env template
├── .gitignore                         # Ignores node_modules, dist, .env*, coverage
├── eslint.config.js                   # ESLint 9 flat config for src/ and server/
├── README.md                          # Full-stack setup, SQL instructions, dev & test commands
├── database_setup.sql                 # Consolidated manual Supabase SQL setup (Sections 1-30, 36 tables)
├── index.html                         # Vite entry HTML (Playfair Display & DM Sans Google Fonts)
├── package.json                       # Full-stack scripts (dev, dev:client, dev:server, lint, test, build)
├── package-lock.json                  # Locked npm dependency tree
├── postcss.config.js                  # PostCSS Tailwind + Autoprefixer config
├── tailwind.config.js                 # AURA Warm Editorial Luxury design tokens
├── vite.config.js                     # Vite (/api proxy -> localhost:5000) + Vitest jsdom config
├── public\
│   └── aura-logo.png                  # AURA gold logo asset (copied from ref/)
├── ref\                               # Owner-supplied reference docs & imagery (6 files, untouched)
├── supabase\
│   └── migrations\
│       ├── README.md                  # Migration rules & practices
│       ├── 0001_initial_schema.sql    # Baseline migration (34 tables)
│       ├── 0002_phase2_admin_workflows.sql # Phase 2 migration (return_requests, cancellation_requests, 5 perms)
│       └── 0003_aura_user_model.sql   # AURA User Model (profiles extension, staff_profiles, get_my_user_context)
├── server\                            # Node.js + Express Backend API (/api/v1)
│   ├── index.js                       # HTTP server entrypoint & graceful shutdown
│   ├── app.js                         # Express app factory (helmet, cors, rateLimit, routes, errors)
│   ├── config\env.js                  # Zod-validated backend env loader
│   ├── lib\                           # errors.js, response.js, supabase.js
│   ├── middleware\                    # auth.js, errorHandler.js, requestId.js, validate.js
│   ├── models\                        # Domain models & Zod schemas
│   │   └── user.model.js              # Unified AURA User Model & Supabase context helpers
│   ├── routes\
│   │   ├── index.js                   # /api/v1 router
│   │   ├── health.routes.js           # GET /api/v1/health & GET /api/v1/health/db
│   │   ├── auth.routes.js             # GET/PATCH /api/v1/auth/me (AURA User Model)
│   │   ├── admin.routes.js            # /api/v1/admin router
│   │   ├── admin.payments.routes.js   # Payment & refund foundation routes
│   │   ├── admin.returns.routes.js    # Return & cancellation review routes
│   │   └── admin.reports.routes.js    # Sales, product performance & inventory reports
│   └── test\
│       ├── api.test.js                # Phase 1 Express API & middleware tests (8 tests)
│       ├── admin.api.test.js          # Phase 2 Express Admin API tests (6 tests)
│       └── user.model.test.js         # AURA User Model & /auth/me tests (5 tests)
└── src\                               # React + Vite Frontend
    ├── App.jsx                        # Protected admin routing & permission guards
    ├── index.css                      # Tailwind directives, CSS variables, focus rings, reduced motion
    ├── main.jsx                       # React entry point
    ├── components\
    │   ├── layout\AdminLayout.jsx     # Responsive sidebar/drawer, top bar, notifications popover
    │   └── ui\                        # Badge, Button, Card, DataTable, FormField, Modal, StateViews, StorageImage
    ├── context\AuthContext.jsx        # Session, profile, roles, permissions & first-owner bootstrap
    ├── lib\                           # api.js, audit.js, formatters.js, supabase.js
    ├── pages\
    │   ├── AccessGatePage.jsx         # DB setup guide, one-time first-owner bootstrap, access denied
    │   ├── BannersPage.jsx            # Homepage banner CRUD & Storage upload
    │   ├── CategoriesPage.jsx         # Category hierarchy CRUD & cycle check
    │   ├── CouponsPage.jsx            # Coupon rules CRUD
    │   ├── CustomersPage.jsx          # Customer list/detail & derived real order totals
    │   ├── DashboardPage.jsx          # Real DB-backed KPIs, low-stock, orders, movements, logs
    │   ├── InventoryPage.jsx          # Stock levels, atomic adjust_inventory_stock RPC, ledger
    │   ├── LoginPage.jsx              # Admin sign-in (no public signup)
    │   ├── LogsPage.jsx               # Read-only activity_logs viewer
    │   ├── OrdersPage.jsx             # Orders list/detail, snapshots, payments/refunds/shipments, status RPC
    │   ├── PaymentsPage.jsx           # Payment records & refund foundation management
    │   ├── ProductsPage.jsx           # Product CRUD, attributes, normalized variants, multi-image upload
    │   ├── ReportsPage.jsx            # Genuine DB sales, product performance & inventory analytics
    │   ├── ReturnsPage.jsx            # Return & cancellation request review workflow
    │   ├── RolesPage.jsx              # Admin role creation, permission matrix, user assignment
    │   ├── SettingsPage.jsx           # Store identity, policy notes & shipping settings
    │   ├── SuppliersPage.jsx          # Supplier/procurement directory CRUD
    │   └── TaxPage.jsx                # GST pending banner, tax categories & tax rates config
    └── test\                          # components.test.jsx, formatters.test.js, schemaConsistency.test.js, setup.js
```
