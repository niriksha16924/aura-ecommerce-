import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';
import { createPublicSupabaseClient, createUserSupabaseClient } from '../lib/supabase.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * Verifies a Supabase JWT Bearer token via Supabase Auth (`getUser(token)`)
 * and attaches an RLS-scoped Supabase client to `req.auth`.
 */
export function createAuthMiddleware({
  getPublicClient = createPublicSupabaseClient,
  getUserClient = createUserSupabaseClient,
} = {}) {
  async function requireAuth(req, _res, next) {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return next(new UnauthorizedError('Missing or invalid Authorization Bearer token.'));
      }

      const publicClient = getPublicClient();
      if (!publicClient) {
        return next(new Error('Supabase server environment variables are not configured.'));
      }

      const { data, error } = await publicClient.auth.getUser(token);
      if (error || !data?.user) {
        return next(new UnauthorizedError('Invalid or expired authentication session.'));
      }

      const userClient = getUserClient(token);
      req.auth = {
        user: data.user,
        accessToken: token,
        supabase: userClient,
      };
      return next();
    } catch (err) {
      return next(err);
    }
  }

  async function optionalAuth(req, _res, next) {
    try {
      const publicClient = getPublicClient();
      if (!publicClient) {
        return next(new Error('Supabase server environment variables are not configured.'));
      }

      const token = extractBearerToken(req);
      if (!token) {
        req.auth = {
          user: null,
          accessToken: null,
          supabase: publicClient,
        };
        return next();
      }

      const { data, error } = await publicClient.auth.getUser(token);
      if (error || !data?.user) {
        return next(new UnauthorizedError('Invalid or expired authentication session.'));
      }

      const userClient = getUserClient(token);
      req.auth = {
        user: data.user,
        accessToken: token,
        supabase: userClient,
      };
      return next();
    } catch (err) {
      return next(err);
    }
  }

  /**
   * Enforces an admin permission on the server using the authenticated user's
   * RLS-scoped PostgreSQL RPC `has_admin_permission`. Never trusts client headers/body.
   */
  function requireAdminPermission(permissionCode) {
    return async function permissionGuard(req, _res, next) {
      try {
        if (!req.auth?.supabase || !req.auth?.user) {
          return next(new UnauthorizedError('Authentication required.'));
        }

        const { data: allowed, error } = await req.auth.supabase.rpc('has_admin_permission', {
          p_permission_code: permissionCode,
        });

        if (error) {
          return next(error);
        }

        if (!allowed) {
          return next(
            new ForbiddenError(`Admin permission "${permissionCode}" is required for this action.`)
          );
        }

        return next();
      } catch (err) {
        return next(err);
      }
    };
  }

  return { requireAuth, optionalAuth, requireAdminPermission };
}

export const { requireAuth, optionalAuth, requireAdminPermission } = createAuthMiddleware();
