import { Router } from 'express';
import { env } from '../config/env.js';
import { asyncHandler } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createPublicSupabaseClient } from '../lib/supabase.js';

export function createHealthRouter({
  config = env,
  getPublicClient = () => createPublicSupabaseClient(config),
  fetchImpl = globalThis.fetch,
} = {}) {
  const router = Router();

  /**
   * GET /api/v1/health
   * Basic liveness & configuration check (never returns secret values).
   */
  router.get('/', (_req, res) => {
    return sendSuccess(res, {
      service: 'aura-api',
      status: 'ok',
      environment: config.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
      supabaseConfigured: config.isSupabaseConfigured,
      serviceRoleConfigured: Boolean(config.supabaseServiceRoleKey),
    });
  });

  /**
   * GET /api/v1/health/db
   * Read-only verification of Supabase Auth reachability and whether the AURA
   * PostgreSQL schema (database_setup.sql / migrations) has been applied.
   */
  router.get(
    '/db',
    asyncHandler(async (_req, res) => {
      if (!config.isSupabaseConfigured) {
        return sendSuccess(res, {
          configured: false,
          reachable: false,
          schemaInitialized: false,
          ownerBootstrapped: null,
          message: 'Supabase URL or publishable key is not configured.',
        });
      }

      let authStatus = null;
      let reachable = false;
      try {
        const authHealth = await fetchImpl(`${config.supabaseUrl}/auth/v1/health`, {
          headers: { apikey: config.supabasePublishableKey },
        });
        authStatus = authHealth.status;
        reachable = authHealth.ok;
      } catch {
        return sendSuccess(res, {
          configured: true,
          reachable: false,
          schemaInitialized: false,
          ownerBootstrapped: null,
          message: 'Unable to reach Supabase project host.',
        });
      }

      const client = getPublicClient();
      const { data: ownerExists, error: rpcErr } = await client.rpc('has_any_active_owner');

      if (rpcErr) {
        const msg = rpcErr.message || '';
        const missingSchema =
          rpcErr.code === 'PGRST202' ||
          msg.includes('Could not find the function') ||
          msg.includes('does not exist');

        return sendSuccess(res, {
          configured: true,
          reachable,
          authHealthStatus: authStatus,
          schemaInitialized: !missingSchema,
          ownerBootstrapped: null,
          statusCode: rpcErr.code || null,
          message: missingSchema
            ? 'Supabase is reachable, but database_setup.sql / initial migration has not been applied yet.'
            : 'Supabase is reachable, but database verification returned an error.',
        });
      }

      return sendSuccess(res, {
        configured: true,
        reachable,
        authHealthStatus: authStatus,
        schemaInitialized: true,
        ownerBootstrapped: Boolean(ownerExists),
        message: 'Supabase PostgreSQL connection and AURA schema verified.',
      });
    })
  );

  return router;
}
