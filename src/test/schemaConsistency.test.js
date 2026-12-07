import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(process.cwd());
const sql = fs.readFileSync(path.join(rootDir, 'database_setup.sql'), 'utf8');

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Consolidated database_setup.sql & security consistency', () => {
  it('enables RLS on every created public table', () => {
    const createdTables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.([a-z0-9_]+)/g)].map(
      (m) => m[1]
    );
    expect(createdTables.length).toBe(45);

    for (const table of createdTables) {
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it('contains zero permissive USING (true) RLS policies and zero service_role secrets', () => {
    expect(sql).not.toMatch(/USING\s*\(\s*true\s*\)/i);
    expect(sql).not.toMatch(/WITH CHECK\s*\(\s*true\s*\)/i);

    const srcFiles = walkFiles(path.join(rootDir, 'src')).filter(
      (f) => !f.includes(`${path.sep}test${path.sep}`)
    );
    for (const file of srcFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text).not.toMatch(/service_role/i);
    }

    const envExample = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');
    expect(envExample).not.toMatch(/VITE_.*SERVICE_ROLE/i);

    const migration0001 = fs.readFileSync(
      path.join(rootDir, 'supabase', 'migrations', '0001_initial_schema.sql'),
      'utf8'
    );
    const migration0002 = fs.readFileSync(
      path.join(rootDir, 'supabase', 'migrations', '0002_phase2_admin_workflows.sql'),
      'utf8'
    );
    const migration0003 = fs.readFileSync(
      path.join(rootDir, 'supabase', 'migrations', '0003_aura_user_model.sql'),
      'utf8'
    );
    const migration0004 = fs.readFileSync(
      path.join(rootDir, 'supabase', 'migrations', '0004_customer_storefront.sql'),
      'utf8'
    );
    expect(sql.startsWith(migration0001.trimEnd())).toBe(true);
    expect(sql).toContain(migration0002.trim());
    expect(sql).toContain(migration0003.trim());
    expect(sql).toContain(migration0004.trim());
  });

  it('defines every public table and RPC referenced by src/ and server/', () => {
    const codeFiles = [
      ...walkFiles(path.join(rootDir, 'src')),
      ...walkFiles(path.join(rootDir, 'server')),
    ].filter((f) => !f.includes(`${path.sep}test${path.sep}`));
    const referencedTables = new Set();
    const referencedRpcs = new Set();

    for (const file of codeFiles) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/\.from\(\s*'([a-z0-9_]+)'\s*\)/g)) {
        referencedTables.add(m[1]);
      }
      for (const m of text.matchAll(/\.rpc\(\s*'([a-z0-9_]+)'/g)) {
        referencedRpcs.add(m[1]);
      }
    }

    for (const table of referencedTables) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
    }
    for (const fn of referencedRpcs) {
      expect(sql).toContain(`CREATE OR REPLACE FUNCTION public.${fn}`);
    }
  });
});
