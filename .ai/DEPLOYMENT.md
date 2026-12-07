# DEPLOYMENT.md

> **Status (2026-12-04):** Local development codebase only (`dist/` built 2026-12-03). **NOT deployed** to Vercel, Node.js backend hosting, or GitHub. Live Supabase schema execution status is **unverified**.

## Current Environment Inventory
- **Local Root:** `C:\e commerce`
- **Environment File:** `.env` exists (gitignored) containing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. `.env.example` documents safe placeholders.
- **Git / GitHub:** Not initialized (`git` CLI not in PATH; no `.git/` directory; no GitHub remote configured).
- **Frontend Hosting Target:** Vercel (planned for Phase 6).
- **Backend Hosting Target:** Suitable Node.js-compatible host for Express API (TBD in Phase 1/6; do not assume Vercel serverless works unchanged without verifying Express deployment model).
- **Database Hosting:** Supabase PostgreSQL (`database_setup.sql` prepared; manual owner execution status unverified).

## Manual Supabase Setup Checklist (Pending Owner Confirmation)
1. Confirm whether `C:\e commerce\database_setup.sql` has already been executed in the Supabase Dashboard → SQL Editor.
2. If not yet executed: back up any existing data, run `database_setup.sql` in full, and run Section 30 read-only verification queries.
3. Confirm whether the initial Owner user exists in Supabase Authentication → Users and has completed `bootstrap_first_owner`.

## Security Rules
- Never commit `.env` or expose `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, or webhook secrets in `VITE_*` variables, frontend bundles, chat, or GitHub.
- Document backups, rollback procedures, and production smoke tests before Phase 6 go-live.
