# AURA — Home Décor E-Commerce Platform

Single-brand Direct-to-Customer (D2C) home décor e-commerce platform for **AURA** (*Own the room quietly.*), built with **React + Vite + Tailwind CSS**, a **Node.js + Express** backend API, and **Supabase PostgreSQL** with Row Level Security (RLS).

## Architecture Overview
- **Frontend (`src/`):** React 19 + Vite + Tailwind CSS. Proxies `/api/*` requests to the Express backend during development (`vite.config.js`).
- **Backend (`server/`):** Node.js + Express API under `/api/v1` with `helmet`, `cors`, `express-rate-limit`, Zod request validation, unified JSON envelopes, Supabase JWT verification (`requireAuth`), and DB-enforced RBAC (`requireAdminPermission`).
- **Database (`database_setup.sql` & `supabase/migrations/`):** PostgreSQL schema (34 RLS-enabled tables, triggers, `SECURITY DEFINER` RPCs, private `aura-media` Storage bucket).

## Quick Start

### 1. Execute Database Setup in Supabase (Manual Owner Step)
> **Note:** Live connectivity checks show the Supabase project is reachable, while the AURA schema has not yet been applied.

1. Open your Supabase project Dashboard and back up any existing data.
2. Open **SQL Editor** → **New Query**.
3. Copy and paste the full contents of [`database_setup.sql`](./database_setup.sql) (which includes the verification queries in Section 30; Sections 1–29 also match [`supabase/migrations/0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql)) and click **Run**.
4. Inspect the Section 30 read-only verification query outputs to confirm all 34 tables, RLS policies, RPCs, `aura-media` bucket, and minimal config seeds are present.
5. In Supabase Dashboard → **Authentication** → **Users**, click **Add user** to create your first Owner email + password account.

### 2. Configure Environment Variables
Copy `.env.example` to `.env` if needed (never commit `.env`):
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
VITE_API_BASE_URL=/api/v1

PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
```
> Never put `SUPABASE_SERVICE_ROLE_KEY` or Razorpay secrets in any `VITE_*` variable.

### 3. Install & Run Locally
```bash
npm install
npm run dev
```
This runs both:
- Frontend (Vite): `http://localhost:5173` (`npm run dev:client`)
- Backend (Express API): `http://localhost:5000` (`npm run dev:server`)

Verify backend and database connectivity:
- `GET http://localhost:5000/api/v1/health`
- `GET http://localhost:5000/api/v1/health/db`

### 4. Lint, Test & Build
```bash
npm run lint
npm test
npm run build
```

## Project Memory
See [`.ai/CURRENT_STATE.md`](./.ai/CURRENT_STATE.md) and [`.ai/TASKS.md`](./.ai/TASKS.md) for current phase status, architecture, schema, decisions, and phase completion gates.
