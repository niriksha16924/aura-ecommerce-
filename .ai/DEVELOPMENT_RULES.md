# DEVELOPMENT_RULES.md

1. **Inspect Before Coding:** Read `.ai/CURRENT_STATE.md`, `PROJECT_CONTEXT.md`, `TASKS.md`, `DECISIONS.md`, and inspect actual code before modifying anything.
2. **Phase-Gate Discipline:** Work sequentially through Phases 1–6. Never skip completion gates or start implementation without owner authorization when blocked.
3. **Preserve Working Code:** Do not delete, overwrite, or replace existing working modules without explaining why and obtaining approval where needed.
4. **Do Not Invent Business Rules:** Record unresolved decisions in `.ai/DECISIONS.md`. Never fabricate prices, shipping fees, GSTINs, tax rates, policies, products, reviews, stock levels, or analytics.
5. **Clear Architecture Separation:** Keep React UI (presentation), Express backend (trusted business rules, checkout totals, stock/coupon validation, authorization, webhooks, external APIs), and Supabase PostgreSQL/Auth/Storage cleanly separated.
6. **Defense-in-Depth Security:** Enforce authorization on the Express backend and via Supabase RLS—never rely on hidden frontend navigation. Never expose service-role keys, payment secrets, or credentials in frontend code or Git.
7. **Database Integrity:** Use migrations, UUIDs where appropriate, timezone-aware timestamps, integer minor units (paise) for money, transaction-safe stock operations, and immutable historical snapshots on orders/invoices (no destructive cascade deletes on historical records).
8. **Design & Accessibility (`ref/DESIGN.md`):** Use consistent design tokens, reusable components, responsive desktop/tablet/mobile layouts, WCAG 2.2 AA contrast, keyboard navigation, visible focus states, reduced-motion support, and consistent loading/empty/error/success/disabled states.
9. **Honest Testing & Verification:** Only report tests or checks as passing after running them post-final-edit and observing real results. Never claim DB, payment, courier, or deployment works without verifying.
10. **Continuous `.ai/` Maintenance:** Update `.ai/` project memory after every meaningful development task so another AI agent can continue seamlessly without chat history.
