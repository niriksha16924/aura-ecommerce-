# PROJECT_CONTEXT.md — AURA E-Commerce

## 1. Project Identity
- **Brand Name:** AURA
- **Original Documented Tagline (Current Default):** `"Own the room quietly."`
- **Proposed Tagline (Unconfirmed):** `"Decor • Dream • Live Beautifully"` (appears in `ref/Golden Aura Home Décor Logo.png`; do not replace the documented tagline without owner approval)
- **Store Type:** Single-brand store
- **Business Model:** Direct-to-Customer (D2C)
- **Business Category:** Home décor e-commerce
- **Project Context:** College project
- **Business Location:** Udupi, Karnataka, India
- **Sales Region:** Across India
- **Inventory Ownership:** Managed by AURA
- **Price Positioning:** Affordable (exact price band TBD)
- **Expected Customer Age Group:** 28–54
- **Main Specified Product:** Ceramic decorative vases
- **Product Formats:** Physical and digital (digital product formats, delivery rules, and refund rules TBD)
- **Intended Platforms:** Responsive website, with future Android and iOS applications able to reuse backend APIs

## 2. Source References (`ref/`)
- `ref/DESIGN.md` — Primary visual and UX specification (Warm Editorial Luxury + Modern Minimalism + Pinterest-inspired Home Décor)
- `ref/PROJECT_OVERVIEW.md` — Business requirements, customer/admin/staff scope, and open decisions
- `ref/AURA_Master_Development_Prompt_and_Analysis.md` — Reference analysis, gaps, 6-phase roadmap, and Master Prompt template
- `ref/AURA_Step5_Admin_Panel_Database_Development_Prompt.md` — Step 5 scoping prompt (used by prior 2026-12-03 build for Admin Panel + `database_setup.sql`)
- `ref/E-commerce Website Design _ Modern Online Store UI_UX - 057.jpeg` — Visual layout reference ("DecorAura" storefront; do not copy brand name, logo, exact copy, or product images)
- `ref/Golden Aura Home Décor Logo.png` — Gold AURA wordmark with house roofline, 4-pane window, orbit swoosh, star sparkles, and proposed tagline `"Decor • Dream • Live Beautifully"` (also copied to `public/aura-logo.png`)

## 3. Design Direction (`ref/DESIGN.md`)
- **Concept:** Warm Editorial Luxury + Modern Minimalism + Pinterest-inspired Home Décor
- **Color Tokens:**
  - Cream (`#F8F2ED`) — Main background
  - Warm white (`#FFFBF7`) — Cards / form surfaces
  - Burgundy (`#551923`) — Primary accent / announcement strip / CTAs
  - Deep burgundy (`#351116`) — Footer / dark campaign panels / admin sidebar
  - Burgundy hover (`#702633`) — Hover/active state
  - Blush (`#E9D8D1`), Sand (`#D5C0B1`), Taupe (`#A58F82`) — Soft surfaces & muted accents
  - Charcoal (`#292323`), Muted text (`#766B66`), Border (`#E6DAD3`)
  - Restrained gold accents (e.g., `#9E7730`) aligned with AURA logo
- **Typography:** Elegant serif for major headings (`Playfair Display` / `Cormorant Garamond` / `DM Serif Display`) and clean sans-serif for navigation, forms, and product info (`DM Sans` / `Inter` / `Manrope`). Existing repo uses `Playfair Display` + `DM Sans`.
- **Homepage Recommended Order:** Announcement bar → Main navigation header → Split editorial hero → Service assurance strip → Shop by category → Collection/campaign banner → Featured products → Lifestyle inspiration → Genuine customer reviews (when available) → Newsletter → Footer.
- **UX & Accessibility:** Responsive desktop/tablet/mobile, WCAG 2.2 AA target, keyboard navigation, visible focus states, reduced-motion support, honest policies (no unverified promises or fabricated data).

## 4. Product Catalogue & Functional Scope
- **Product Variants:** Size, Color, Material, Style (not every product needs every variant). Category hierarchy, digital formats, and initial product count remain undecided.
- **Customer Features (23):** Registration, login/logout, guest checkout, product browsing, category browsing, search, filters & sorting, product details, image galleries, variant selection, wishlist, shopping cart, checkout, order confirmation, order history, order tracking, cancellation requests, return requests, refund requests, product reviews & ratings, discount coupons, notifications, customer support/chat.
- **Admin Features (17):** Admin auth, dashboard, product management, category management, variant management, image management, inventory management, order management, customer management, coupon management, payment record management, sales reports, analytics, return/refund management, website banner management, business settings, administrative activity records.
- **Staff Features:** Separate staff panel/accounts with owner-approved role names and permission matrix, enforced on backend and database.

## 5. Confirmed Technology Direction (Master Prompt)
- **Frontend:** React + Vite (currently JS + Tailwind CSS in `src/`; TypeScript evaluation pending owner decision)
- **Backend:** Node.js + Express (not yet implemented in repo)
- **Database:** Supabase PostgreSQL (34-table `database_setup.sql` exists locally; live execution unverified; migrations structure not yet created)
- **Storage & Auth & RLS:** Evaluate Supabase Auth, Supabase Storage, Supabase RLS, and Database Migrations
- **External Integrations (Phase 5):** Razorpay (sandbox first) and third-party courier (provider TBD)
- **Source Control & Hosting:** GitHub + Vercel (frontend) + Node.js-compatible backend host

## 6. Six Development Phases (Master Prompt)
1. **Phase 1:** Project Setup and Architecture
2. **Phase 2:** Complete Admin Panel
3. **Phase 3:** Customer Website
4. **Phase 4:** Staff Panel and Permissions
5. **Phase 5:** Payment Gateway, GST, Shipping and Business Settings
6. **Phase 6:** Testing, Security and Deployment
