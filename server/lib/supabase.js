import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

const clientOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};

/**
 * Returns an anonymous/public Supabase client for auth verification and public reads.
 */
export function createPublicSupabaseClient(config = env) {
  if (!config.supabaseUrl || !config.supabasePublishableKey) return null;
  return createClient(config.supabaseUrl, config.supabasePublishableKey, clientOptions);
}

/**
 * Returns a request-scoped Supabase client acting as the authenticated user
 * so PostgreSQL Row Level Security (RLS) applies to every query.
 */
export function createUserSupabaseClient(accessToken, config = env) {
  if (!config.supabaseUrl || !config.supabasePublishableKey || !accessToken) return null;
  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    ...clientOptions,
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

/**
 * Returns a privileged service-role Supabase client when configured on the server.
 * Must NEVER be exposed to frontend code or used to bypass authorization checks.
 */
export function createServiceSupabaseClient(config = env) {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) return null;
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, clientOptions);
}
