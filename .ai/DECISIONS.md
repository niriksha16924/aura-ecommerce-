# DECISIONS.md

## 1. Confirmed Business & Design Decisions (From Prompt & `ref/PROJECT_OVERVIEW.md`)
| Area | Confirmed Decision | Source |
|---|---|---|
| Brand Name | AURA | Master Prompt §4 |
| Tagline (Current Default) | `"Own the room quietly."` (do not replace with `"Decor • Dream • Live Beautifully"` without explicit owner approval) | Master Prompt §4 |
| Store Type & Model | Single-brand Direct-to-Customer (D2C) home décor store | Master Prompt §4 |
| Location & Sales Region | Business located in Udupi, Karnataka, India; selling across India | Master Prompt §4 |
| Inventory Ownership | Managed by AURA | Master Prompt §4 |
| Price Positioning & Audience | Affordable; expected customer age group 28–54; college project | Master Prompt §4 |
| Primary Specified Product | Ceramic decorative vases (physical and digital formats both in scope) | Master Prompt §4–5 |
| Product Variant Dimensions | Size, Color, Material, Style (not every product needs every dimension) | Master Prompt §5 |
| Design Direction | Warm Editorial Luxury + Modern Minimalism + Pinterest-inspired (`ref/DESIGN.md` tokens: `#F8F2ED`, `#FFFBF7`, `#551923`, `#351116`, `#702633`, `#E9D8D1`, `#D5C0B1`, `#A58F82`, `#292323`, `#766B66`, `#E6DAD3`; restrained gold accent for logo) | Master Prompt §9–10 |
| Typography Direction | Display serif + clean sans-serif (existing repo uses `Playfair Display` + `DM Sans`) | Master Prompt §11, `index.html` |
| Payment Gateway & Methods | Razorpay preferred (test mode first); UPI, Cards, Net Banking, Wallets, COD intended | Master Prompt §15, Phase 5 |
| Shipping Model | Third-party courier + fixed shipping charge model | Master Prompt Phase 5D |
| GST Registration | Planned, not confirmed completed | Master Prompt Phase 5C |
| Source Control & Frontend Host | GitHub + Vercel | Master Prompt §14 |

## 2. Phase 1 Architecture & Evaluation Decisions (2026-12-04)
| Area | Decision | Rationale & Impact |
|---|---|---|
| Hybrid Full-Stack Architecture | **Preserved** existing `src/` Admin Panel + added **`server/` Node.js + Express** API (`/api/v1`) | Satisfies Master Prompt §14–15 without discarding existing working Admin UI; Express handles JWT auth, RBAC checks, health/DB checks, and all future checkout, Razorpay, courier, and mobile-reusable APIs. |
| TypeScript Evaluation | **Keep JavaScript (ES Modules)** consistently across `src/` and `server/`, paired with ESLint 9 + Zod validation | Preserves all existing `.js`/`.jsx` files and tests cleanly, avoids mixed JS/TS complexity for a beginner owner, and provides runtime schema validation via Zod on Express. |
| Supabase Auth, Storage & RLS | **Keep Supabase Auth + RLS + Storage** (`aura-media`), verified server-side via JWT on Express | Defense in depth: Express verifies Bearer JWTs via `supabase.auth.getUser(token)` and runs queries through a user-scoped RLS client or server-only service role when explicitly needed in later phases. |
| Database Migrations | **Added `supabase/migrations/0001_initial_schema.sql`** alongside consolidated `database_setup.sql` | Establishes numbered migration practices (`supabase/migrations/README.md`) while keeping `database_setup.sql` intact for manual Supabase SQL Editor setup. |
| Money Representation | Integer minor units (`bigint` paise) | Aligned across PostgreSQL, Express, and React UI. |

## 3. Decisions Requiring Owner Confirmation Before Phase 1 Implementation
### Architecture & Tooling (Blocking Phase 1)
1. **Express Backend vs. Existing Direct-Supabase Admin Panel:** Should we add the `server/` Node.js + Express backend (per Master Prompt §14–15) and progressively route admin/checkout/payment/mobile-reusable APIs through Express, while preserving the existing working `src/` UI?
2. **JavaScript vs. TypeScript:** Should we keep JavaScript for the existing `src/` Admin Panel (and choose JS or TS for the new `server/` Express backend and Phase 3 storefront), or migrate `src/` to TypeScript?
3. **Database Execution & Migration Strategy:** Has `database_setup.sql` already been executed in your Supabase project (`qcmswnpqlyvddnkuqwgt`)? Going forward, should we keep `database_setup.sql` as the baseline and track new Phase 1–6 schema changes as numbered `supabase/migrations/` files?
4. **Supabase Auth, Storage & RLS Evaluation:** Confirm continuing with Supabase Auth (verified via JWT on Express + RLS in PostgreSQL) and Supabase Storage (`aura-media` private/public media split + private digital asset bucket later).
5. **Tagline & Logo Confirmation:** Confirm keeping `"Own the room quietly."` as the storefront tagline or switching to `"Decor • Dream • Live Beautifully"` (from `ref/Golden Aura Home Décor Logo.png`), and confirm `public/aura-logo.png` as the final brand asset.

### Business & Operational Decisions (Blocking Later Modules / Phases)
6. **Digital Products (Blocks Digital Fulfilment in Phase 3):** Exact digital items (e.g., styling guides, printables, 3D/CAD), file formats, delivery/access method, and refund rules.
7. **Catalogue & Pricing (Blocks Initial Seed/Storefront Content):** Initial category/subcategory hierarchy, initial product count, product attributes, and "affordable" INR price range.
8. **Staff Roles & Permissions (Blocks Phase 4):** Approved role names, exact View/Create/Edit/Archive/Approve/Export permissions per role, access to customer PII/orders/inventory/payments, refund approval rules, and activation/deactivation rules.
9. **Shipping & Courier (Blocks Phase 5D):** Chosen third-party courier provider/aggregator, fixed shipping fee (INR), any exceptions/free-shipping thresholds, serviceable pincodes, and return shipping rules.
10. **Cash on Delivery (Blocks Phase 5B):** COD confirmation process, eligible regions, cancellation handling, and dispatch rules.
11. **GST & Invoices (Blocks Phase 5C):** Current registration status, GSTIN (only once registered), applicable HSN/SAC and tax rates, invoice numbering/format (regular vs. GST, PDF/email).
12. **Returns, Cancellations & Reviews (Blocks Phase 2/3 Workflows):** Return window, eligibility/exclusions, refund process, review moderation rules, and coupon stacking rules.
13. **Customer Support, Notifications & Legal Policies (Blocks Phase 3):** Support/chat workflow or provider, email/SMS notification provider, official business contact details/hours, and verified Privacy/Terms/Shipping/Return policy copy.
14. **Mobile App Scope:** Confirm Phase 1–6 focuses on Web + reusable Express APIs, with Android/iOS (e.g., React Native) deferred until APIs are ready.
