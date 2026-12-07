import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { z } from 'zod';
import { createApp } from '../app.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../lib/response.js';

const testConfig = {
  nodeEnv: 'test',
  isProduction: false,
  port: 5000,
  corsOrigins: ['http://localhost:5173'],
  supabaseUrl: 'https://example.supabase.co',
  supabasePublishableKey: 'sb_publishable_test_key',
  supabaseServiceRoleKey: '',
  isSupabaseConfigured: true,
};

describe('AURA Express Backend API Foundations', () => {
  it('GET /api/v1/health returns standard success envelope and security headers', async () => {
    const app = createApp({ config: testConfig });
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toMatchObject({
      service: 'aura-api',
      status: 'ok',
      supabaseConfigured: true,
      serviceRoleConfigured: false,
    });
    expect(res.body.meta.requestId).toBe(res.headers['x-request-id']);
  });

  it('GET /api/v1/health/db reports uninitialized schema when RPC returns PGRST202', async () => {
    const mockPublicClient = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.has_any_active_owner' },
      }),
    };
    const mockFetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });

    const app = createApp({
      config: testConfig,
      routesDeps: {
        health: {
          config: testConfig,
          getPublicClient: () => mockPublicClient,
          fetchImpl: mockFetch,
        },
      },
    });

    const res = await request(app).get('/api/v1/health/db');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toMatchObject({
      configured: true,
      reachable: true,
      schemaInitialized: false,
      ownerBootstrapped: null,
    });
  });

  it('GET /api/v1/health/db reports initialized schema when RPC succeeds', async () => {
    const mockPublicClient = {
      rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
    };
    const mockFetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });

    const app = createApp({
      config: testConfig,
      routesDeps: {
        health: {
          config: testConfig,
          getPublicClient: () => mockPublicClient,
          fetchImpl: mockFetch,
        },
      },
    });

    const res = await request(app).get('/api/v1/health/db');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      reachable: true,
      schemaInitialized: true,
      ownerBootstrapped: true,
    });
  });

  it('returns 404 standard error envelope for unknown API routes', async () => {
    const app = createApp({ config: testConfig });
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('GET /api/v1/auth/me rejects missing Bearer token with 401', async () => {
    const app = createApp({ config: testConfig });
    const res = await request(app).get('/api/v1/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /api/v1/auth/me verifies JWT via Supabase Auth and returns profile/roles', async () => {
    const mockPublicClient = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-123', email: 'owner@aura.in' } },
          error: null,
        }),
      },
    };
    const mockUserClient = {
      from: vi.fn((table) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: 'user-123', email: 'owner@aura.in', full_name: 'Owner', is_active: true },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({
                data: [{ is_active: true, role: { id: 'r1', code: 'owner', name: 'Owner', is_active: true } }],
                error: null,
              }),
            }),
          }),
        };
      }),
    };

    const authMiddleware = createAuthMiddleware({
      getPublicClient: () => mockPublicClient,
      getUserClient: () => mockUserClient,
    });

    const app = createApp({
      config: testConfig,
      routesDeps: { auth: { authMiddleware } },
    });

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer valid-jwt-token');

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.user.email).toBe('owner@aura.in');
    expect(res.body.data.roles).toEqual([{ id: 'r1', code: 'owner', name: 'Owner' }]);
  });

  it('requireAdminPermission denies unauthorized users with 403', async () => {
    const mockAuthMw = createAuthMiddleware({
      getPublicClient: () => ({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'u-1', email: 'customer@example.com' } },
            error: null,
          }),
        },
      }),
      getUserClient: () => ({
        rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
      }),
    });

    const express = (await import('express')).default;
    const { requestIdMiddleware } = await import('../middleware/requestId.js');
    const { createErrorHandler } = await import('../middleware/errorHandler.js');
    const mini = express();
    mini.use(requestIdMiddleware);
    mini.use(express.json());
    mini.post(
      '/test-protected',
      mockAuthMw.requireAuth,
      mockAuthMw.requireAdminPermission('products.write'),
      validateBody(z.object({ name: z.string().min(2) })),
      (req, res) => sendSuccess(res, req.body)
    );
    mini.use(createErrorHandler({ isProduction: false }));

    const denied = await request(mini)
      .post('/test-protected')
      .set('Authorization', 'Bearer some-token')
      .send({ name: 'Ceramic Vase' });

    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });

  it('validateBody returns 400 VALIDATION_ERROR on invalid payload', async () => {
    const app = createApp({ config: testConfig });
    const schema = z.object({ name: z.string().min(3) });
    // Register route before error handlers by testing middleware directly via a minimal express mount
    const express = (await import('express')).default;
    const { requestIdMiddleware } = await import('../middleware/requestId.js');
    const { createErrorHandler } = await import('../middleware/errorHandler.js');
    const mini = express();
    mini.use(requestIdMiddleware);
    mini.use(express.json());
    mini.post('/validate', validateBody(schema), (req, res) => sendSuccess(res, req.body));
    mini.use(createErrorHandler({ isProduction: false }));

    const res = await request(mini).post('/validate').send({ name: 'A' });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('name');
    expect(app).toBeTruthy();
  });
});
