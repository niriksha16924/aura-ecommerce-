import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_PUBLISHABLE_KEY: z.string().optional().or(z.literal('')),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().or(z.literal('')),
});

/**
 * Loads and validates backend environment variables without leaking secrets.
 * Falls back to VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY in local dev
 * when server-specific aliases are omitted from `.env`.
 */
export function loadEnv(overrides = {}) {
  const raw = {
    NODE_ENV: overrides.NODE_ENV ?? process.env.NODE_ENV ?? 'development',
    PORT: overrides.PORT ?? process.env.PORT ?? 5000,
    CORS_ORIGIN: overrides.CORS_ORIGIN ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173',
    SUPABASE_URL: (overrides.SUPABASE_URL ?? process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim(),
    SUPABASE_PUBLISHABLE_KEY: (
      overrides.SUPABASE_PUBLISHABLE_KEY ??
      process.env.SUPABASE_PUBLISHABLE_KEY ??
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
      ''
    ).trim(),
    SUPABASE_SERVICE_ROLE_KEY: (
      overrides.SUPABASE_SERVICE_ROLE_KEY ??
      process.env.SUPABASE_SERVICE_ROLE_KEY ??
      ''
    ).trim(),
  };

  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid backend environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const configuredOrigins = data.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const vercelOrigins = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .map((host) => (host || '').trim().replace(/^https?:\/\//, ''))
    .filter(Boolean)
    .map((host) => `https://${host}`);

  return {
    nodeEnv: data.NODE_ENV,
    isProduction: data.NODE_ENV === 'production',
    port: data.PORT,
    corsOrigins: Array.from(new Set([...configuredOrigins, ...vercelOrigins])),
    supabaseUrl: data.SUPABASE_URL || '',
    supabasePublishableKey: data.SUPABASE_PUBLISHABLE_KEY || '',
    supabaseServiceRoleKey: data.SUPABASE_SERVICE_ROLE_KEY || '',
    isSupabaseConfigured: Boolean(data.SUPABASE_URL && data.SUPABASE_PUBLISHABLE_KEY),
  };
}

export const env = loadEnv();
