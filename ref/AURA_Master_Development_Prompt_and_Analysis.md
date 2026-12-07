# AURA E-Commerce --- Project Analysis, Gaps & Master Development Prompt

**Document purpose:** Prepare the AURA project for development with an
AI coding agent.\
**Status:** Planning and analysis only. No application code has been
generated.\
**Source references:** `ref/DESIGN.md` and `ref/PROJECT_OVERVIEW.md`
supplied in the conversation.

------------------------------------------------------------------------

# Part 1 --- Reference Analysis

## 1.1 Project identity and business model

  Area                     Current understanding
  ------------------------ --------------------------
  Brand                    AURA
  Business                 Home décor e-commerce
  Store model              Single-brand store
  Business model           Direct-to-customer (D2C)
  Business location        Udupi, Karnataka, India
  Sales region             Across India
  Inventory                Managed by AURA
  Price positioning        Affordable
  Main specified product   Ceramic decorative vases
  Product formats          Physical and digital
  Intended platforms       Website, Android and iOS

The project overview identifies the original tagline as **"Own the room
quietly."** A later branding discussion proposed **"Decor • Dream • Live
Beautifully."** The new tagline is a proposal and must not silently
replace the original until the owner confirms the choice.

## 1.2 Design analysis

The design reference describes a warm, editorial, image-led home décor
storefront. The intended AURA adaptation should feel minimal, elegant,
modern, creative and Pinterest-inspired.

### Reference design tokens

  Element                    Reference value
  -------------------------- ---------------------------------------
  Main background            `#F8F2ED`
  Card background            `#FFFBF7`
  Primary burgundy           `#551923`
  Deep burgundy              `#351116`
  Main text                  `#292323`
  Secondary text             `#766B66`
  Soft section panel         `#E9D8D1`
  Input border               `#E6DAD3`
  Display font suggestions   Playfair Display / Cormorant Garamond
  Body font suggestions      DM Sans / Inter

These are reference recommendations, not final immutable brand
decisions. AURA's gold logo treatment can be incorporated as a
restrained accent after the final brand palette is approved.

### Homepage structure

1.  Announcement bar.
2.  Main navigation.
3.  Editorial hero section.
4.  Service assurance strip.
5.  Category cards.
6.  Collection/campaign banner.
7.  Featured products.
8.  Room inspiration section.
9.  Genuine customer reviews, if available.
10. Newsletter and footer.

### Design and UX expectations

-   Responsive desktop, tablet and mobile layouts.
-   Consistent design tokens and reusable components.
-   Product cards with clear prices, variants and availability.
-   Search, filters and sorting.
-   Accessible forms and controls.
-   Keyboard navigation and visible focus states.
-   WCAG 2.2 AA contrast target.
-   Reduced-motion support.
-   Loading, empty, error, success and disabled states.
-   Optimized product and lifestyle imagery.
-   No fabricated reviews, stock levels, discounts or delivery promises.

## 1.3 Customer functionality

The project overview marks the following customer capabilities as
required:

-   Registration and login.
-   Guest checkout.
-   Product and category browsing.
-   Search and filters.
-   Product details and image galleries.
-   Wishlist.
-   Shopping cart.
-   Checkout.
-   Order tracking and order history.
-   Cancellation requests.
-   Return and refund requests.
-   Product reviews and ratings.
-   Coupons and discounts.
-   Notifications.
-   Customer support/chat.

Physical and digital products need separate fulfilment logic. The
digital product types and delivery method have not yet been defined.

## 1.4 Admin functionality

The planned admin panel includes:

-   Admin dashboard.
-   Product management.
-   Category management.
-   Inventory management.
-   Order management.
-   Customer management.
-   Coupon management.
-   Payment management.
-   Sales reports and analytics.
-   Return/refund management.
-   Website banner management.

Dashboard metrics must come from actual database records. Do not create
fake revenue, order or customer statistics.

## 1.5 Staff functionality

Staff accounts and role-based permissions are required. The final staff
roles, number of staff members and exact permission matrix are not
confirmed.

Possible roles such as Super Admin, Admin, Store Manager, Inventory
Manager, Order Manager and Customer Support are suggestions only. Obtain
owner approval before assigning them.

## 1.6 Business operations and integrations

  -----------------------------------------------------------------------
  Area                    Confirmed               Still to define
  ----------------------- ----------------------- -----------------------
  Payments                Razorpay preference;    Account setup,
                          UPI, cards, net         credentials, COD
                          banking, wallets and    workflow
                          COD selected            

  Shipping                Third-party courier;    Courier provider,
                          fixed shipping charge   amount, serviceability
                                                  and delivery rules

  GST                     Registration is planned Registration status,
                                                  GSTIN and applicable
                                                  tax configuration

  Invoices                Invoice requirements    Format, numbering,
                          need implementation     fields and delivery

  Inventory               Managed by AURA         Reservation, stock
                                                  adjustment and
                                                  low-stock rules

  Returns                 Return/refund           Eligibility, time
                          functionality required  limits, conditions and
                                                  process

  Digital products        Both physical and       Digital catalogue and
                          digital formats         secure delivery
                          selected                
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# Part 2 --- Gaps and Clarification Register

Do not invent answers to these questions. Record them in
`.ai/DECISIONS.md` and ask the owner when they block implementation.

## High-priority decisions

1.  **Digital products:** What digital items will AURA sell? How will
    customers receive them?
2.  **Shipping charge:** What is the fixed shipping fee? Are there
    exceptions?
3.  **Courier provider:** Which courier company or aggregator will be
    used? Is an API account available?
4.  **Staff roles:** Which roles are required, and what can each role
    view, create, edit, approve or delete?
5.  **GST:** Is the business registered yet? What tax configuration and
    invoice requirements apply once registration is complete?
6.  **Returns/refunds:** What are the return window, eligibility rules,
    exclusions and refund process?
7.  **Tagline:** Keep "Own the room quietly" or approve "Decor • Dream •
    Live Beautifully"?
8.  **Mobile apps:** Are Android and iOS apps part of the first release,
    or a later phase? Is React Native/Expo acceptable?

## Medium-priority decisions

1.  Initial product count and launch catalogue.
2.  Final category hierarchy.
3.  Product attributes and required variant combinations.
4.  Product image count and image ownership.
5.  Definition and price range of "affordable".
6.  Final color palette, logo variants and typography.
7.  Customer language requirements.
8.  Email, SMS and push notification providers.
9.  Customer support/chat provider or workflow.
10. Review moderation rules.
11. Coupon rules, stacking and usage limits.
12. COD availability and order confirmation process.
13. Admin/staff account count.
14. Business contact details and customer support hours.
15. Privacy, terms, shipping and return policy content.

## Known requirement tensions

-   The design reference recommends burgundy and cream, while the
    project overview emphasizes cream/ivory and also asks for colorful,
    futuristic creativity. Resolve this through an approved AURA design
    system rather than mixing styles arbitrarily.
-   The original tagline and newer proposed tagline differ. Treat the
    newer tagline as unconfirmed.
-   Physical and digital products need different fulfilment and delivery
    flows.
-   GST registration is planned, not confirmed complete.
-   Website plus Android/iOS are in the intended platform scope, but the
    release sequence is unknown.

------------------------------------------------------------------------

# Part 3 --- Proposed Technical Architecture

## 3.1 Selected technology direction

  Layer                           Technology
  ------------------------------- ----------------------------------------------------------
  Customer/admin/staff frontend   React + Vite
  Backend                         Node.js + Express
  Database                        Supabase PostgreSQL
  Authentication                  Supabase Auth, with server-side authorization
  File storage                    Supabase Storage
  Database access protection      Supabase Row Level Security
  Payment provider                Razorpay
  Shipping                        Third-party courier integration, provider TBD
  Source control                  GitHub
  Frontend hosting                Vercel
  Backend hosting                 Select a suitable Node.js hosting provider
  Mobile                          React Native + Expo is a proposal requiring confirmation

Prefer TypeScript for maintainability unless the existing repository
establishes a different approved convention.

## 3.2 Architecture principles

-   React handles presentation and client-side interactions.
-   Express handles trusted business logic, authorization, payment
    verification, webhooks and third-party integrations.
-   Supabase PostgreSQL stores application data.
-   Supabase Auth manages identity.
-   Supabase RLS provides database-level protection in addition to
    backend authorization.
-   Supabase Storage holds product images and appropriately protected
    digital assets.
-   Payment secrets and service-role credentials must remain
    server-side.
-   Never trust payment success information supplied only by the
    browser.
-   Use database transactions for related operations that must succeed
    or fail together.
-   Keep order item price, name and tax information as historical
    snapshots.
-   Prevent overselling through safe stock reservation and inventory
    updates.

## 3.3 Proposed repository structure

This is a proposed structure, not a claim about the current repository.
Inspect the actual project before creating, moving or deleting files.

``` text
AURA/
├── .ai/
│   ├── PROJECT_CONTEXT.md
│   ├── CURRENT_STATE.md
│   ├── PROGRESS.md
│   ├── TASKS.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── FILE_MAP.md
│   ├── DEVELOPMENT_LOG.md
│   ├── BUGS_AND_ISSUES.md
│   ├── DECISIONS.md
│   ├── TESTING.md
│   ├── DEPLOYMENT.md
│   └── DEVELOPMENT_RULES.md
├── client/
├── server/
├── supabase/
│   ├── migrations/
│   └── seed/
├── mobile/                 # only if approved
├── ref/
│   ├── DESIGN.md
│   └── PROJECT_OVERVIEW.md
├── .env.example
├── .gitignore
└── README.md
```

## 3.4 Proposed database entities

Evaluate and finalize the schema based on actual requirements:

-   profiles
-   roles
-   permissions
-   role_permissions
-   staff_assignments
-   addresses
-   categories
-   products
-   product_images
-   product_variants
-   inventory
-   inventory_movements
-   carts
-   cart_items
-   wishlists
-   wishlist_items
-   orders
-   order_items
-   payments
-   refunds
-   shipments
-   coupons
-   coupon_redemptions
-   reviews
-   return_requests
-   cancellation_requests
-   notifications
-   banners
-   support_requests
-   activity_logs
-   business_settings
-   tax_settings
-   invoices
-   digital_assets
-   digital_download_access

This is a planning inventory, not an approved final schema. Define
columns, types, constraints, indexes, foreign keys, deletion behavior
and access policies before writing migrations.

------------------------------------------------------------------------

# Part 4 --- Six-Phase Development Roadmap

## Phase 1 --- Project setup and architecture

-   Inspect the existing repository and all reference materials.
-   Preserve existing working code.
-   Establish or verify React + Vite frontend.
-   Establish or verify Node.js + Express backend.
-   Configure Supabase.
-   Establish environment variable handling.
-   Define API conventions and error handling.
-   Design and review database schema.
-   Create reviewed database migrations.
-   Establish design tokens and reusable UI foundations.
-   Create and populate all `.ai` documentation files.
-   Verify development startup and database connectivity.

**Exit gate:** The development environment works, architecture and
schema are documented, initial tests pass, and `.ai` documentation is
initialized.

## Phase 2 --- Complete Admin Panel

-   Protected admin authentication.
-   Dashboard with real metrics.
-   Product CRUD and publishing.
-   Product images and variants.
-   Category management.
-   Inventory and stock movement.
-   Order management.
-   Customer management.
-   Coupons and discounts.
-   Payment records.
-   Sales reports.
-   Return/refund management.
-   Banner/content management.
-   Admin activity logs.

**Exit gate:** Admin workflows work against real backend and database
operations, with permissions and tests.

## Phase 3 --- Customer Website

-   Homepage and brand presentation.
-   Shop and category pages.
-   Search, filters and sorting.
-   Product detail pages and galleries.
-   Variant selection and availability.
-   Wishlist.
-   Cart and quantity updates.
-   Customer registration and login.
-   Guest checkout.
-   Checkout and order confirmation.
-   Customer profile and addresses.
-   Order history and tracking.
-   Cancellation and return requests.
-   Reviews and ratings.
-   Notifications and customer support.
-   About, contact, privacy, terms and policy pages.

**Exit gate:** A customer can complete the approved shopping journey end
to end in a test environment.

## Phase 4 --- Staff Panel and permissions

-   Staff authentication.
-   Approved staff roles.
-   Permission matrix.
-   Role-restricted navigation.
-   Backend permission enforcement.
-   Protected data access.
-   Staff activity tracking.
-   Account activation and deactivation.
-   Permission and unauthorized-access tests.

**Exit gate:** Staff can perform only the operations explicitly granted
to their role.

## Phase 5 --- Payments, GST, shipping and business settings

-   Razorpay test-mode integration.
-   Server-side payment verification.
-   Webhook signature verification.
-   Idempotent webhook processing.
-   Payment status and failure handling.
-   Refund workflow.
-   COD workflow.
-   Configurable fixed shipping fee.
-   Third-party courier integration after provider selection.
-   Shipment tracking.
-   Configurable tax settings.
-   Invoice generation after requirements are confirmed.
-   Store and business settings.

**Exit gate:** Sandbox integrations and operational workflows pass
tests. Production activation waits for valid business accounts and owner
approval.

## Phase 6 --- Testing, security and deployment

-   Unit tests.
-   API integration tests.
-   Database tests.
-   Frontend tests.
-   End-to-end shopping tests.
-   Authentication and authorization tests.
-   Payment and webhook tests.
-   Shipping workflow tests.
-   Responsive QA.
-   Accessibility QA.
-   Performance optimization.
-   Security review.
-   GitHub repository setup.
-   Vercel frontend deployment.
-   Backend hosting.
-   Production Supabase configuration.
-   Environment variable setup.
-   Migration and backup plan.
-   Final handover documentation.

**Exit gate:** Production-readiness checklist is complete, deployment is
verified, and known limitations are documented.

------------------------------------------------------------------------

# Part 5 --- Master Development Prompt for the AI Coding Agent

Copy the prompt below into the AI coding agent after placing the
reference documents inside the project's `ref` directory.

------------------------------------------------------------------------

## MASTER DEVELOPMENT PROMPT --- AURA

### ROLE

Act as a senior full-stack architect, software engineer, UI/UX designer,
database engineer, security engineer and QA engineer.

Build a complete, maintainable and production-oriented e-commerce
platform for AURA, a single-brand home décor D2C business.

This is not a static mockup. Approved features must have working
frontend behavior, backend APIs, database persistence, validation,
authorization and appropriate tests.

### 1. First action: inspect, do not code

Before writing or changing application code:

1.  Inspect the entire existing repository.
2.  Locate and read every file in `ref/`.
3.  Read `DESIGN.md` and `PROJECT_OVERVIEW.md` completely.
4.  Inspect source code, configuration, dependencies, environment
    examples, migrations and existing tests.
5.  Identify what already works and must be preserved.
6.  Compare the implementation with the requirements and identify gaps.
7.  Report conflicts, missing decisions and technical risks.
8.  Do not assume the repository is empty.
9.  Do not delete, replace or restructure existing work without
    justification.
10. Do not invent missing business requirements.

If a missing decision blocks a task, ask the owner. If it does not block
the task, record it and proceed with reversible work.

### 2. Project context

-   Brand: AURA.
-   Business: Home décor e-commerce.
-   Store model: Single-brand D2C.
-   Location: Udupi, Karnataka, India.
-   Sales region: India.
-   Inventory: Managed by the business.
-   Main specified product: Ceramic decorative vases.
-   Product formats: Physical and digital.
-   Price positioning: Affordable.
-   Platforms: Responsive website and intended Android/iOS applications.

The existing tagline is "Own the room quietly." The newer proposal
"Decor • Dream • Live Beautifully" is not confirmed. Do not replace the
tagline without approval.

### 3. Technology direction

-   Frontend: React + Vite.
-   Backend: Node.js + Express.
-   Database: Supabase PostgreSQL.
-   Authentication: Supabase Auth.
-   File storage: Supabase Storage.
-   Database security: Supabase RLS plus backend authorization.
-   Payment: Razorpay.
-   Shipping: Third-party courier, provider not yet selected.
-   Source control: GitHub.
-   Frontend hosting: Vercel.
-   Backend hosting: Suitable Node.js hosting provider.
-   Mobile: React Native + Expo is proposed; confirm before
    implementation.

Use TypeScript where appropriate and consistent with the existing
repository. Do not add unnecessary frameworks or services.

### 4. Design direction

Follow `ref/DESIGN.md` as the design blueprint, adapted to the AURA
identity.

The experience must be warm, editorial, elegant, minimal, image-led and
Pinterest-inspired.

Use the documented cream, warm-white, burgundy, charcoal and blush
tokens as starting values. Incorporate the approved AURA logo and gold
accent tastefully after brand approval.

Build reusable components, responsive layouts and consistent design
tokens. Follow accessibility, keyboard navigation, reduced-motion and
image-performance guidance.

Do not copy another brand's logo, content or imagery.

### 5. Required development phases

**Phase 1 --- Project setup and architecture** - Inspect repository. -
Configure frontend, backend and Supabase. - Define environment
variables. - Design and review database schema. - Establish API
conventions and security foundations. - Initialize `.ai`
documentation. - Test startup and connectivity.

**Phase 2 --- Admin panel** - Authentication and protected routes. -
Dashboard. - Product and category management. - Product variants and
images. - Inventory. - Orders. - Customers. - Coupons. - Payments. -
Reports. - Returns/refunds. - Homepage banners. - Activity logs.

**Phase 3 --- Customer website** - Homepage. - Shop and categories. -
Search, filters and sorting. - Product details and galleries. - Wishlist
and cart. - Login, registration and guest checkout. - Checkout and
confirmation. - Customer account and addresses. - Order history and
tracking. - Cancellation and return requests. - Reviews. - Notifications
and support. - Informational and policy pages.

**Phase 4 --- Staff panel** - Staff login. - Approved roles. -
Permission matrix. - Restricted navigation and APIs. - Staff activity
records. - Authorization tests.

**Phase 5 --- Payments, GST, shipping and business settings** - Razorpay
test integration. - Server-side verification and webhooks. - Payment
failure and refund handling. - COD. - Configurable fixed shipping fee. -
Third-party courier integration. - Tracking. - Configurable tax
settings. - Invoices. - Business settings.

Do not invent shipping amounts, courier details, GST registration data
or tax rates.

**Phase 6 --- Testing, security and deployment** - Unit, integration and
end-to-end tests. - Security and permission tests. - Responsive and
accessibility QA. - Performance optimization. - GitHub. - Vercel
frontend deployment. - Backend hosting. - Production Supabase. -
Environment and release documentation.

### 6. Database expectations

Evaluate the entity list in this document. Finalize tables, fields,
constraints, indexes, relationships, migrations and RLS policies before
implementation.

Use historical order snapshots for product names, prices and tax
details. Prevent overselling. Use transactions for related operations.
Keep payment status and order status consistent.

### 7. Mandatory `.ai` memory system

Create `.ai/` in the project root with:

-   `PROJECT_CONTEXT.md`
-   `CURRENT_STATE.md`
-   `PROGRESS.md`
-   `TASKS.md`
-   `ARCHITECTURE.md`
-   `DATABASE_SCHEMA.md`
-   `FILE_MAP.md`
-   `DEVELOPMENT_LOG.md`
-   `BUGS_AND_ISSUES.md`
-   `DECISIONS.md`
-   `TESTING.md`
-   `DEPLOYMENT.md`
-   `DEVELOPMENT_RULES.md`

Read these files before every new task or coding session.

Update them whenever features, files, database structures, bugs, tests,
decisions or deployment configuration change.

### 8. Mandatory `CURRENT_STATE.md` format

Always record:

-   Current phase.
-   Current task.
-   Completed work.
-   Remaining work.
-   Incomplete or blocked work.
-   Known bugs.
-   Files last modified.
-   Database changes.
-   Last successful tests and their results.
-   Exact next action.
-   Decisions or access needed from the owner.

Another AI agent must be able to continue from this document without
previous chat history.

### 9. Development rules

1.  Preserve working functionality.
2.  Use reusable components and maintainable code.
3.  Keep frontend and backend responsibilities separate.
4.  Validate input on the server.
5.  Enforce authorization on the server and database.
6.  Never expose secrets in frontend code or GitHub.
7.  Never trust browser-only payment status.
8.  Do not hardcode business settings that should be configurable.
9.  Do not fabricate data or claim untested functionality works.
10. Handle loading, empty, error and success states.
11. Test each meaningful feature.
12. Document technical decisions.
13. Update project memory continuously.
14. Do not skip phase completion gates.
15. Mark blocked tasks honestly.

### 10. Phase completion criteria

A phase is complete only when its approved functionality is implemented,
relevant tests pass, errors are documented, access controls are verified
and all `.ai` documents are current.

Do not move forward with unresolved critical failures.

### 11. First response expected

Before implementation, provide:

1.  Repository analysis.
2.  Reference document analysis.
3.  Existing functionality to preserve.
4.  Confirmed requirements.
5.  Unresolved questions and conflicts.
6.  Proposed architecture.
7.  Database design proposal.
8.  Phase 1 task plan.
9.  Initial `.ai` documentation contents.

Then initialize the `.ai` folder and execute Phase 1 only.

**Final instruction:** Treat the repository, `ref/` documents and `.ai/`
documentation as the source of truth. Build AURA incrementally, verify
each feature, protect business and customer data, and maintain enough
project memory for another AI coding agent to continue independently.

------------------------------------------------------------------------

# Part 6 --- Required `.ai` Documentation and Maintenance Plan

Create these files in the project root:

  -----------------------------------------------------------------------
  File                                Required content
  ----------------------------------- -----------------------------------
  `PROJECT_CONTEXT.md`                Business, design, requirements and
                                      project scope

  `CURRENT_STATE.md`                  Exact stopping point, unfinished
                                      work and next action

  `PROGRESS.md`                       Completed, ongoing, pending and
                                      blocked milestones

  `TASKS.md`                          Phase-wise task checklist

  `ARCHITECTURE.md`                   Frontend, backend, services and API
                                      design

  `DATABASE_SCHEMA.md`                Tables, relationships, constraints
                                      and migrations

  `FILE_MAP.md`                       Important file paths and
                                      responsibilities

  `DEVELOPMENT_LOG.md`                Chronological development changes

  `BUGS_AND_ISSUES.md`                Known errors, causes, fixes and
                                      verification

  `DECISIONS.md`                      Confirmed decisions and open
                                      questions

  `TESTING.md`                        Test cases and actual results

  `DEPLOYMENT.md`                     GitHub, hosting, environment and
                                      release instructions

  `DEVELOPMENT_RULES.md`              Coding, security, testing and
                                      documentation rules
  -----------------------------------------------------------------------

## Documentation maintenance checklist

After each meaningful task:

-   [ ] Update CURRENT_STATE.md.
-   [ ] Update PROGRESS.md.
-   [ ] Update TASKS.md.
-   [ ] Update FILE_MAP.md when files change.
-   [ ] Update DATABASE_SCHEMA.md when schema changes.
-   [ ] Update DEVELOPMENT_LOG.md.
-   [ ] Record bugs and fixes.
-   [ ] Record important decisions.
-   [ ] Record actual test results.
-   [ ] Update deployment notes when needed.

------------------------------------------------------------------------

# Part 7 --- Initial Project Status

  Item                                    Status
  --------------------------------------- -----------------------------------
  Reference analysis                      Completed from supplied documents
  Gap identification                      Completed
  Architecture proposal                   Prepared
  Six-phase roadmap                       Prepared
  Master development prompt               Prepared
  `.ai` file plan                         Prepared
  Repository inspection by coding agent   Pending
  Actual `.ai` folder creation            Pending
  Application development                 Not started
  Database implementation                 Not started
  Testing                                 Not started
  Deployment                              Not started

**Exact next action:** Place `DESIGN.md` and `PROJECT_OVERVIEW.md` in
the actual project's `ref/` folder, open the repository in the selected
AI coding agent, and provide Part 5 of this document. The agent must
inspect the actual repository and initialize `.ai/` before writing
application code.

**Important:** This document is a development plan and prompt. It does
not claim that the project repository, `.ai` directory, database,
integrations or application have already been created.
