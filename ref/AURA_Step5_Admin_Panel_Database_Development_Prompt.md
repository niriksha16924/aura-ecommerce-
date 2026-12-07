# AURA --- Step 5: Admin Panel & Database Development Prompt

**Purpose:** Copy-ready implementation handoff for the AI coding agent.\
**Scope:** Admin panel and one consolidated Supabase PostgreSQL setup
script.\
**Status:** Planning prompt only. No code has been written and no
database has been created.

## 1. Reference analysis and source-of-truth findings

The AURA reference documents found for this analysis are:

-   `ref/DESIGN.md` --- detailed warm editorial luxury design blueprint.
-   `ref/PROJECT_OVERVIEW.md` --- business requirements, selected
    features and open decisions.
-   `master_development_prompt.md` and
    `AURA_Master_Development_Prompt_and_Analysis.md` --- earlier project
    planning, architecture and `.ai` documentation guidance.

The `(1)` copies of the reference documents are duplicate copies, not
separate requirement sets.

**Repository limitation:** The actual working repository was not
available for direct inspection here. The reference documents and
previous planning files were found, but the current live contents of
`.ai/` could not be verified. The coding agent must inspect the actual
project root. If `.ai/` exists, read and preserve it. If missing,
initialize it. Do not claim that the repository or database has already
been inspected or modified.

### Confirmed AURA requirements

-   Brand: **AURA**.
-   Single-brand, direct-to-customer home décor store.
-   Business location: Udupi, Karnataka, India; intended sales region:
    across India.
-   Inventory is managed by AURA.
-   Specified product example: ceramic decorative vases.
-   Physical and digital product types are intended; digital product
    types and delivery rules remain undecided.
-   Product variant dimensions identified: size, color, material and
    style. Not every product needs every variant.
-   Affordable price positioning.
-   Existing documented tagline: **"Own the room quietly."** A later
    logo phrase "Decor • Dream • Live Beautifully" is not confirmed as a
    replacement. Do not silently change the tagline.
-   Admin features in the project overview: dashboard, products,
    categories, inventory, orders, customers, coupons, payment records,
    sales reports, returns/refunds and homepage banners.
-   Staff accounts and role-based permissions are required, but actual
    staff roles and permission matrix are unknown.
-   Razorpay is the preferred future payment gateway. UPI, cards, net
    banking, wallets and COD are selected for the eventual store.
-   Third-party courier and fixed shipping fee model are confirmed;
    provider and fee amount are unknown.
-   GST registration is planned, not confirmed complete. GSTIN,
    applicable tax setup and invoice requirements are not supplied.

### Design direction for the admin panel

`DESIGN.md` primarily describes the customer storefront. Translate its
visual language into a calm, professional operations dashboard rather
than copying the storefront layout:

-   Warm cream/ivory page backgrounds and warm-white content surfaces.
-   Burgundy/deep burgundy for primary actions and active navigation.
-   Charcoal text, muted warm-grey secondary text and soft neutral
    borders.
-   Restrained gold accents only where appropriate to AURA branding.
-   Elegant serif typography for selected page titles; clean sans-serif
    typography for tables, forms and navigation.
-   Spacious layouts, clear hierarchy, reusable components and
    restrained shadows.
-   Responsive sidebar/drawer, keyboard accessibility, visible focus
    states, WCAG 2.2 AA contrast target.
-   Responsive tables, useful empty/loading/error/success states and no
    decorative motion that slows admin work.

### Scope boundaries

This is **Phase 1: Admin Panel and Database**, as requested in Step 5.
It overrides older roadmap phase numbering.

Included: admin-only dashboard and workflows, admin
authentication/authorization, database schema, admin-side staff/role
administration foundations, catalogue, brands, categories, suppliers,
inventory, pricing, tax configuration, coupons, orders, customers,
banners, settings, notifications and audit logs.

Explicitly excluded: - Customer-facing storefront, public shopping
pages, customer portal and checkout UI. - Staff-facing portal, staff
workspace or staff-specific panel. Admin-side staff records and
permission configuration may be built. - Razorpay/payment gateway
integration, payment capture, webhooks or live refunds. - Courier API
integration or live shipment booking. - Mobile application. - Production
deployment unless separately authorized.

The database may include carefully justified foundations for later
customer orders, payment records, returns and digital fulfilment, but do
not implement their customer-facing workflows or external integrations
in this phase.

### Decisions not to invent

Record these in `.ai/DECISIONS.md`; ask only when they block safe
implementation:

  -----------------------------------------------------------------------
  Area                    Known                   Still unknown
  ----------------------- ----------------------- -----------------------
  Staff                   Accounts and role       Role names, permission
                          permissions required    matrix, staff count

  GST                     Registration planned    GSTIN, effective date,
                                                  rates, invoice rules

  Catalogue               Home décor, ceramic     Final categories,
                          vases, four variant     attributes, variant
                          dimensions              combinations

  Digital goods           Digital products        Product types and
                          intended                delivery/access rules

  Dealers                 User requested          Whether this means
                          dealer/supplier         suppliers/procurement
                          management              contacts or another
                                                  relationship

  Brand                   AURA is single-brand    Whether a separate
                                                  brand table is useful

  Shipping                Third-party courier,    Provider, amount,
                          fixed fee               exceptions

  Coupons                 Required                Stacking, usage limits,
                                                  eligibility and date
                                                  rules

  Returns                 Required in future      Window, eligibility and
                                                  process

  Notifications           Required                Email/SMS/push provider

  Business settings       Required                Final contact details,
                                                  policies and support
                                                  information
  -----------------------------------------------------------------------

Do not create fake products, customers, suppliers, orders, reviews,
discounts, GSTINs, tax rates, shipping amounts or analytics.

------------------------------------------------------------------------

# 2. Copy-ready development prompt for the AI coding agent

## ROLE AND FIRST RULE

You are the senior engineer, database designer and UI developer
responsible for building the AURA Admin Panel and preparing its Supabase
PostgreSQL database.

The owner is a beginner and will manually execute the SQL in Supabase
SQL Editor. Explain setup and verification steps in simple language.

**Do not start coding until the repository/reference audit is complete,
blocking questions are reported, and the owner explicitly authorizes
development.**

## 2.1 Mandatory repository audit --- before coding

1.  Inspect the actual repository root, directory tree, Git status and
    uncommitted changes.
2.  Inspect all of `ref/`, especially `DESIGN.md`, `PROJECT_OVERVIEW.md`
    and supplied images/assets.
3.  Inspect `.ai/` and read all existing project-memory documents,
    especially `CURRENT_STATE.md`, `PROJECT_CONTEXT.md`, `TASKS.md`,
    `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `DECISIONS.md`,
    `DEVELOPMENT_RULES.md`, `FILE_MAP.md`, `TESTING.md`,
    `BUGS_AND_ISSUES.md` and `DEVELOPMENT_LOG.md`.
4.  If `.ai/` is missing, initialize the documented files before
    application implementation. If it exists, preserve history and
    reconcile it with the real repository.
5.  Inspect `package.json`, Vite configuration, React entry points,
    router, CSS, Tailwind setup, Supabase client, environment files,
    assets, tests and existing SQL.
6.  User-selected stack: React + Vite + JavaScript + HTML/CSS + Tailwind
    CSS + Supabase PostgreSQL. Use the versions and conventions already
    present where possible.
7.  Do not convert to TypeScript or add Express/a separate backend
    unless the actual repository or an approved architecture decision
    requires it. Prefer Supabase client + strict RLS for ordinary admin
    data access. If privileged work requires a server/Edge Function,
    explain why and ask before adding it.
8.  Report existing work, missing pieces, conflicts, risks and blocking
    decisions. Do not ask again for information already confirmed.
9.  Do not reset Git, delete assets, overwrite working code or
    restructure the project without explaining why and receiving
    approval where destructive.
10. Do not execute SQL in the owner's Supabase project. The owner runs
    it manually.

## 2.2 Admin shell and navigation

Build a protected admin application with AURA branding, responsive
sidebar/drawer, header, page titles, breadcrumbs where useful, profile
menu, notification indicator and reusable components.

Create reusable: - Data tables, filters, search, sorting and
pagination. - Forms, field validation and clear error messages. -
Dialogs, drawers and confirmation prompts. - Status badges, cards and
dashboard metric components. - Loading, empty, error, success and
disabled states.

Show only modules the authenticated admin is authorized to access. Use
INR and consistent date/time formatting. No fake records or fake success
messages.

## 2.3 Admin authentication and permissions

Use Supabase Auth if compatible with the existing project.

-   Sign-in/sign-out, protected routes, session restoration and
    expired-session handling.
-   No public admin registration page.
-   Never grant admin access merely because a user has signed up.
-   Access must depend on trusted database role/permission assignments.
-   Never trust role names or permissions supplied by browser state or
    editable user metadata.
-   Prevent removal/deactivation of the last active owner/super-admin.
-   Record sensitive admin actions in an audit log.
-   Never expose password hashes, tokens or auth secrets in application
    tables.

Provide a safe first-owner bootstrap process. Do not hardcode a real
Auth user UUID. The owner creates the Auth user in Supabase first, then
follows a documented protected assignment procedure. Never create a
public function that lets any visitor grant themselves admin privileges.

The exact staff roles and permission matrix are undecided. Build a
flexible role/permission model. Seed only a minimum owner-level
administrator role and the permissions needed for implemented modules.
Do not silently invent a complete operational staff hierarchy.

## 2.4 Dashboard

Show database-backed metrics such as total orders, orders awaiting
action, sales where reliable data exists, product count, active
products, low-stock items, customer count, active coupons, recent
orders, recent inventory movements and recent admin activity.

Every metric must come from actual records or safe database
views/functions. Define "sales" precisely. If no real records exist,
show a genuine empty state such as "No sales data yet". Do not fabricate
charts, revenue or customer counts. Use indexed, bounded queries and
pagination.

## 2.5 Product catalogue

Implement real CRUD for: - Name/title, unique slug, SKU/product code. -
Description and optional short description. - Product type: physical or
digital. - Status: draft, active/published or archived. -
Category/subcategory relationship. - Brand association only if useful
for the confirmed single-brand model. - Supplier association where
relevant. - MRP, selling price, optional cost price only if approved. -
Currency (INR default). - Tax category reference, once approved. -
Product attributes/specifications. - Variants and multiple images. -
Image ordering, alt text and primary image selection. - Created/updated
timestamps and actor references where appropriate.

Rules: - Use one consistent money representation: integer minor units
(paise) or PostgreSQL `numeric` with explicit precision/rounding.
Document the choice. Never use JavaScript floating point as
authoritative money arithmetic. - Validate MRP and selling price;
selling price must not exceed MRP unless an approved rule permits it. -
Do not store independently editable derived discounts unnecessarily. -
Do not invent product content or media. - Archive products referenced by
historical orders instead of destructive deletion. - Store image files
in Supabase Storage and metadata/path in PostgreSQL. - Validate file
type, size and ownership; browser checks alone are insufficient.

## 2.6 Variants and attributes

Support product-level attributes and flexible variant dimensions for
size, color, material and style. Allow each product to use only relevant
dimensions. Support products with no variants.

Each variant may have its own SKU, price/MRP, stock and active state.
Enforce uniqueness of the same option combination within a product. Use
a normalized option/value/variant relationship rather than adding a new
hardcoded column for every future option.

## 2.7 Brand management

AURA is a single-brand store. Do not turn it into a marketplace. Use
either a simple store-brand settings record or a small brands table if
there is a genuine catalogue need. Do not create arbitrary external
brands or sample records. Preserve the approved tagline unless the owner
confirms a change.

## 2.8 Category and subcategory management

Support name, unique slug, description, nullable parent category,
display order, active state and optional image. Prevent self-parenting
and category cycles. Prevent deletion when products or child categories
depend on a category; archive/deactivate instead.

The overview mentions home décor, decorative home accents, interior
styling pieces and ceramic decorative vases, but says the exact
hierarchy must be confirmed. Do not silently invent the final taxonomy.

## 2.9 Dealer/supplier management

Because AURA is a single-brand D2C store, interpret this as a
supplier/procurement directory unless the owner clarifies otherwise.

Possible fields: supplier/business name, contact person, phone/email,
address, optional GSTIN (only if supplied), notes and active state. Link
suppliers to products only where useful.

Do not build dealer storefronts, seller logins, commissions,
multi-vendor listings, supplier portals or a full purchase-order
workflow unless approved. If "dealer" means something else, ask before
implementing.

## 2.10 Inventory

Track stock at variant level when variants exist, otherwise at product
level. Include: - On-hand quantity. - Reserved quantity only if an
actual reservation workflow exists. - Derived available quantity. -
Inventory movement ledger with type, quantity delta, reason, reference
and timestamp. - Manual stock adjustment with mandatory reason. -
Low-stock threshold. - Nonnegative stock constraints unless an approved
policy says otherwise.

Use a transaction-safe database function for adjustments so the
inventory balance and movement ledger cannot diverge. Do not allow an
unprotected browser update to stock. Do not implement order-driven stock
reservation/deduction in this phase.

## 2.11 Pricing, MRP and discounts

Support MRP, selling price, optional restricted cost price, currency,
active/effective state and derived discount display. Coupons are
separate from product base price. Preserve historical order price
snapshots. No checkout pricing or payment capture in this phase.

## 2.12 GST, CGST, SGST and IGST

GST registration is planned, not confirmed. Build a configurable tax
foundation only.

-   Do not seed GSTIN, registration date, tax rate or active
    registration status.
-   Do not assume all products share one tax rate.
-   Support tax categories/rates and effective dates only after owner
    confirmation.
-   Represent CGST + SGST and IGST components separately where
    applicable, without deciding legal applicability or rates.
-   Keep tax logic centralized.
-   Preserve immutable tax snapshots on future order lines/invoices.
-   Prevent overlapping effective configurations for the same tax
    category/jurisdiction.
-   Mark tax configuration as pending/unconfirmed until verified.
-   Do not issue legally represented GST invoices in this phase.

Tax setup and invoice compliance must be checked by the owner with an
appropriate tax professional before production.

## 2.13 Coupons and promotions

Admin CRUD fields: normalized unique code, description, discount type
(percentage/fixed), value, optional maximum discount, minimum order
value, start/end timestamps, active state, usage limits, per-customer
limit and optional product/category eligibility.

Validate values and date ranges. Coupon stacking rules remain undecided.
Do not apply coupons in checkout in this phase or seed fake redemptions.

## 2.14 Orders

Prepare order foundations and admin list/detail views only where real
order data exists. Model: - Order number, customer reference (nullable
for future guest orders), currency. - Order status separately from
fulfillment and payment status. - Subtotal, discount, shipping, tax and
grand total snapshots. - Billing/shipping address snapshots. - Order
items with product/variant name, SKU, options, unit price, quantity,
discount and tax snapshots. - Status history and admin notes.

Do not create fake orders, checkout, payment gateway integration,
Razorpay, courier APIs or live refunds. Never recalculate historical
totals from current product/tax settings. Constrain status transitions
and audit them.

## 2.15 Customers

Admin-side records/list/detail views only. Link authenticated customer
identity to Supabase Auth where applicable; guest orders must remain
possible in the future. Store only genuine supplied data. Derive order
count/spend only from valid records. Do not build public customer
registration or a customer portal in this phase. Never expose passwords
or tokens.

## 2.16 Staff administration --- not a staff panel

Build only admin-side staff identity/profile references, role
assignment/revocation, access activation/deactivation and activity
visibility as approved. Do not build staff dashboards, staff navigation,
staff login experience, task queues or staff portal. Role names and
permissions remain owner decisions.

## 2.17 Banners and homepage content

Admin CRUD for title, optional subtitle, desktop/mobile image
references, alt text, approved link target, display order, schedule and
draft/active/archived state. Do not build the public homepage or seed
promotional claims.

## 2.18 Shipping settings

AURA selected a third-party courier and fixed fee model. Provider,
amount and exceptions are unknown. Provide nullable/unconfigured
settings for fee, currency, activation and provider reference. Do not
hardcode an amount or integrate courier APIs in this phase.

## 2.19 Website/business settings

Support store name/tagline, logo/media reference, contact/support
details, currency/locale defaults, supplied business address,
shipping/tax configuration status and policy/content references. Do not
invent contact details, social links, policies or legal statements.
Never store secrets as ordinary settings.

## 2.20 Notifications and activity logs

Create in-app admin notifications for real system/admin events with
event type, title/message, target admin, read state and timestamps. No
email/SMS/WhatsApp/push integration in this phase.

Audit sensitive actions: product/category edits, stock adjustments,
coupon changes, order status changes, settings changes, role/permission
changes and media changes. Store actor, action, entity, timestamp and
safe metadata. Do not log passwords, tokens, secrets or unnecessary
personal data. Ordinary admins must not edit/delete audit history.
Derive actor identity from trusted auth context, not a browser-supplied
ID.

------------------------------------------------------------------------

# 3. One consolidated SQL file

Create exactly one setup file at the repository root:

`database_setup.sql`

Do not create multiple disconnected SQL setup files. Do not execute this
file against the owner's Supabase project. The owner will manually run
it.

The file must be self-contained, commented, numbered and ordered by
dependencies. Include: 1. Purpose, prerequisites, warnings and manual
execution note. 2. Required extensions. 3. Enums/lookup tables. 4.
Timestamp helper functions. 5. Profiles and admin roles/permissions. 6.
Store settings/brand configuration. 7. Categories. 8. Suppliers. 9.
Products and attributes. 10. Variants and option values. 11. Product
image metadata. 12. Inventory and inventory movements. 13. Tax
categories/rates/configuration. 14. Coupons and eligibility
relationships. 15. Customers/addresses. 16. Orders and immutable
order-item snapshots. 17. Payment/refund/shipment record foundations
only (no integration). 18. Banners/content. 19. Notifications. 20.
Activity logs. 21. Constraints and foreign keys. 22. Indexes. 23. Update
and business-rule triggers. 24. Protected database functions. 25. RLS
enablement. 26. RLS policies. 27. Storage buckets and storage object
policies where supported. 28. Minimal seed data. 29. Safe owner-admin
bootstrap instructions/function. 30. Read-only verification queries.

### Schema design rules

Use normalized relational design, UUID primary keys unless justified
otherwise, deliberate foreign-key deletion behavior, unique/check
constraints, indexes on foreign keys and frequent filters,
timezone-aware timestamps and consistent currency handling.

Avoid comma-separated values, duplicate editable data, unconstrained
status strings, unnecessary JSON blobs and destructive cascade deletion
of historical records. JSONB is acceptable for genuinely flexible
metadata or immutable snapshots when justified and documented.

Suggested entity checklist (create only what serves this phase): -
Identity: `profiles`, `admin_roles`, `admin_permissions`,
`admin_role_permissions`, `admin_user_roles`. - Store: `store_settings`,
`store_brand` or `brands`. - Catalogue: `categories`, `suppliers`,
`products`, `product_attributes`, `product_option_types`,
`product_option_values`, `product_variants`,
`product_variant_option_values`, `product_images`. - Stock: `inventory`,
`inventory_movements`. - Tax/promotions: `tax_categories`, `tax_rates`,
`coupons`, optional coupon eligibility joins. - Future commerce:
`customers`, `customer_addresses`, `orders`, `order_items`,
`order_status_history`, `payments`, `refunds`, `shipments`, optional
`invoices`. - Operations: `banners`, `admin_notifications`,
`activity_logs`.

Do not add cart, wishlist, reviews, customer support, digital download
access or full procurement tables unless needed for a confirmed database
requirement. Record later work in `.ai/TASKS.md`.

### Historical order/invoice accuracy

-   Order lines must preserve product name, SKU, variant/options, unit
    price, MRP if relevant, quantity, discount, tax category/rate and
    tax amounts at purchase time.
-   Preserve customer/address, shipping fee, tax and order totals as
    snapshots.
-   Invoice records, if included, must preserve invoice number/date,
    seller/customer details, line descriptions, tax components and
    totals as immutable snapshots.
-   Never reconstruct a historical invoice from today's product/tax
    settings.
-   Product, supplier, category and tax changes must not rewrite
    completed orders/invoices.
-   Use restrictive deletion or archival where historical records depend
    on an entity.

### RLS and Supabase security

-   Enable RLS on every application table exposed through Supabase API.
-   Add explicit SELECT/INSERT/UPDATE/DELETE policies as appropriate.
-   Deny anonymous access to admin data.
-   Require authenticated users with active approved admin
    role/permission.
-   Check permissions against trusted database records, not editable
    user metadata or client state.
-   Protect role assignment; users must not promote themselves.
-   Avoid recursive RLS policies.
-   Use `SECURITY DEFINER` helpers only when necessary; set safe
    `search_path`, qualify names and restrict execute privileges.
-   Test anonymous, ordinary authenticated and authorized admin access.
-   Never use permissive `USING (true)` policies for admin data.
-   Never expose the service-role key or database password to the
    browser.

### Storage

Where supported through SQL: - Create private buckets for admin-managed
product, category and banner media. - Add `storage.objects` policies
checking bucket and authenticated admin permission. - Restrict
upload/update/delete to authorized admins. - Public read only for media
intended to be publicly displayed later; keep private digital assets
private. - Store paths/metadata in relational tables, not image binary
in PostgreSQL. - Document any bucket configuration that must be
completed manually in Dashboard.

### Functions and triggers

Add only clearly justified functions/triggers: - `updated_at`
maintenance. - Transaction-safe stock adjustment that writes the
inventory ledger. - Permission-check helper. - Audit event recording
where actor identity is trusted. - Future order status transition
validation. - Effective tax configuration validation if needed.

Explain function security and grants. Avoid hidden side effects.

### Seed data

Seed only essential configuration: - Minimum permission catalogue for
implemented modules. - Minimum owner/super-admin role and mappings. -
Confirmed AURA store name and safe defaults such as INR/India where
applicable. - Tax registration must remain pending/unconfirmed. -
Shipping fee must remain unset until supplied. - No fake users,
products, categories, suppliers, customers, orders, coupons or
analytics. - Use safe upsert patterns where practical.

### Idempotency

Design the script for a fresh compatible Supabase project. Explain rerun
behavior. Prefer safe idempotent patterns for extensions, types,
functions, triggers, policies, buckets and seed data. Do not use blanket
`DROP ... CASCADE` or destructive resets. Clearly mark any
non-rerunnable statement. Warn that an existing database must be backed
up and reviewed before applying the script.

------------------------------------------------------------------------

# 4. Manual Supabase setup --- owner executes

The coding agent must not run the SQL in Supabase.

Provide these instructions: 1. Open the correct Supabase project and
confirm it is the intended development project. 2. Back up existing data
before schema changes. 3. Open **SQL Editor** in Supabase Dashboard. 4.
Create a new query. 5. Paste the complete contents of
`database_setup.sql` (or use supported file upload). 6. Run the entire
script and inspect the complete output. 7. If an error occurs, stop and
share the exact error; do not skip statements or rerun random fragments.
8. After successful execution, run the read-only verification queries at
the end of the file. 9. Complete any manual Dashboard steps listed by
the agent. 10. Only then add the Supabase project URL and
publishable/anon key to local environment configuration.

Document manual Dashboard steps where required: - Auth provider settings
and redirect URLs. - First owner account creation in Supabase Auth. -
Protected owner-role bootstrap. - Storage bucket visibility/limits if
not fully configured by SQL. - Email/auth settings if required. -
Backup/restore settings.

Never ask the owner to paste passwords, service-role keys or database
passwords into chat or source control.

The agent must distinguish between: SQL file generated, SQL reviewed
locally, SQL executed by owner, and database verification passed. Do not
say the database is created until the owner confirms success.

### Verification queries

Include read-only checks for: - Required tables. - Foreign keys and
indexes. - RLS enabled on application tables. - Policies on protected
tables. - Functions and triggers. - Storage buckets. - Seeded roles and
permissions. - No fabricated GSTIN/tax rates. - Shipping fee remains
unconfigured. - No fake business records were seeded.

Explain expected successful results.

------------------------------------------------------------------------

# 5. Application/database integration

Every implemented admin screen must use real Supabase operations
matching `database_setup.sql`.

For each module: - Implement read/list, create, update and
archive/delete as appropriate. - Validate data in UI and enforce
constraints in PostgreSQL. - Handle errors visibly. - Refresh UI after
successful mutations. - Use pagination for large lists. - Do not use
hardcoded arrays as fake persistent records. - Do not show success if
the database operation failed. - Do not swallow errors or leave no-op
buttons. - Do not query columns/tables absent from the final SQL. - If a
feature is not connected, mark it incomplete in `.ai/TASKS.md`.

Test each module for authorized read/create/update, invalid data
rejection, safe archive behavior, unauthorized denial, persistence after
reload, search/filter/pagination and activity logging.

## 5.1 Testing

Frontend tests: - Sign-in/out, protected routes, session restoration. -
Responsive navigation. - Forms and validation. - Product CRUD, multiple
images and variants. - Duplicate variant prevention. - Category
hierarchy validation. - Supplier CRUD if included. - Stock adjustment
and movement history. - Coupon validation. - Tax pending state. - Banner
CRUD. - Admin role controls and audit log visibility.

Database tests: - SQL setup on a fresh compatible test environment where
available. - Keys, constraints, indexes, triggers. - Inventory function
atomicity. - Permission checks and RLS for anonymous/normal/admin
users. - Storage policies. - Historical snapshot preservation and
deletion restrictions.

Quality: - Desktop/tablet/mobile. - Keyboard navigation, focus states,
labels and contrast. - Empty/loading/error states. - No console errors
or leaked credentials. - Build/lint/test commands pass.

Do not claim RLS is tested merely because policy SQL exists. Record the
actual test method and result.

## 5.2 Security acceptance criteria

-   No privileged secret in browser bundle, Git or `.env.example`.
-   No public admin signup or self-assigned admin privilege.
-   RLS enabled and tested for every exposed admin table.
-   Storage policies restrict mutations.
-   Audit logs protected from ordinary admin modification.
-   Database and UI validation.
-   Historical snapshots protected.
-   Stock adjustment transaction-safe.
-   No payment gateway or courier integration in this phase.
-   No unverified GST registration/rate claim.

------------------------------------------------------------------------

# 6. `.ai/` project memory

Maintain these files; create them if missing:

-   `.ai/PROJECT_CONTEXT.md`
-   `.ai/CURRENT_STATE.md`
-   `.ai/PROGRESS.md`
-   `.ai/TASKS.md`
-   `.ai/ARCHITECTURE.md`
-   `.ai/DATABASE_SCHEMA.md`
-   `.ai/FILE_MAP.md`
-   `.ai/DEVELOPMENT_LOG.md`
-   `.ai/BUGS_AND_ISSUES.md`
-   `.ai/DECISIONS.md`
-   `.ai/TESTING.md`
-   `.ai/DEPLOYMENT.md`
-   `.ai/DEVELOPMENT_RULES.md`

Requirements: - Read `.ai/` at the beginning of every new coding
session. - `CURRENT_STATE.md` must state exact phase/task,
completed/in-progress/remaining work, blockers, bugs, changed files, SQL
status, actual test results and exact next action. -
`DATABASE_SCHEMA.md` must match the actual SQL: tables, columns, keys,
relationships, indexes, constraints, RLS, functions, triggers, buckets
and seed data. - `FILE_MAP.md` must describe the real tree, not a
proposed one. - `DECISIONS.md` records confirmed choices and open
questions. - `TESTING.md` records commands, environment and actual
results. - `DEVELOPMENT_LOG.md` is append-only. - `BUGS_AND_ISSUES.md`
records reproduction, cause, fix and verification. - `DEPLOYMENT.md`
documents manual SQL execution and local setup; do not claim production
deployment. - Update relevant files after every meaningful change and
before stopping. - Never mark untested features complete.

`database_setup.sql` is the single initial database setup source. Keep
`.ai/DATABASE_SCHEMA.md` and all application queries synchronized with
it. Do not create a competing SQL setup file.

------------------------------------------------------------------------

# 7. Completion gates and deliverables

Do not call this phase complete until: 1. Repository, references and
`.ai/` are inspected and documented. 2. Admin authentication and
protected routes work. 3. Database role/permission checks are enforced,
not merely hidden in the UI. 4. Approved admin modules use real Supabase
operations. 5. Product images and storage policies work. 6. Variants and
inventory behave correctly. 7. Historical order foundations preserve
snapshots. 8. GST/shipping remain unconfigured until owner decisions are
supplied. 9. Exactly one `database_setup.sql` exists and matches the
application. 10. Owner manually executes SQL in Supabase and confirms
verification. 11. Tests and known failures are honestly documented. 12.
`.ai/` is current and another agent can continue without chat history.
13. Customer storefront, staff portal, payment gateway, courier
integration and mobile app have not been started.

Final deliverables: - Repository audit summary. - Admin module
implementation summary. - One `database_setup.sql` at project root. -
Schema/relationship summary (ER diagram source if useful). - Manual
Supabase Dashboard checklist. - SQL execution instructions and
verification queries. - Local run instructions. - Test commands and
actual results. - Open owner decisions. - Updated `.ai/`
documentation. - Exact completed/incomplete/blocked/not-started status.

## Owner decisions to ask only when blocking

1.  Which staff roles are needed and what can each do?
2.  Does "dealer management" mean suppliers/procurement contacts?
3.  Should AURA brand identity be a store setting or separate brand
    record?
4.  What tax configuration applies after GST registration?
5.  What is the approved category hierarchy?
6.  What digital products will be sold and how delivered?
7.  What is the fixed shipping fee and are there exceptions?
8.  Which courier provider will be used?
9.  What coupon stacking/usage rules apply?
10. Which owner/admin account should be bootstrapped?
11. What invoice format and fields will eventually be required?

**Final instruction:** First audit the repository, references and
`.ai/`, then report your plan and blockers. Wait for explicit owner
authorization before coding. When authorized, implement only this scope,
maintain one consolidated `database_setup.sql`, and keep `.ai/`
accurate. Never claim the database is ready until the owner has executed
and verified the SQL.
