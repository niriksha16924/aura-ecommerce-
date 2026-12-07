# AURA Database Migrations

## Structure & Practices
- **`0001_initial_schema.sql`:** Baseline schema (34 RLS-enabled public tables, triggers, `SECURITY DEFINER` RPCs, `aura-media` storage bucket/policies, and minimal non-fabricated configuration seeds). Matches Sections 1–29 of the root `database_setup.sql`.
- **`../database_setup.sql`:** Consolidated single-file manual setup script (includes Section 30 read-only verification queries) kept synchronized for beginner-friendly execution in Supabase Dashboard → SQL Editor.

## Migration Rules
1. Never edit an already-applied migration in place; add a new sequentially numbered migration (`0002_<name>.sql`, `0003_<name>.sql`, etc.).
2. Keep migrations idempotent where possible (`IF NOT EXISTS`, `CREATE OR REPLACE`, `ON CONFLICT DO NOTHING`) without destructive `DROP ... CASCADE`.
3. Every new table exposed in `public` must explicitly enable Row Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`) and define least-privilege policies.
4. Keep historical order and invoice tables free of destructive `ON DELETE CASCADE` on order/item snapshots.
5. Update `.ai/DATABASE_SCHEMA.md` and `src/test/schemaConsistency.test.js` whenever schema migrations change.
