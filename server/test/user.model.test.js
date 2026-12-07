import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import {
  auraUserModelSchema,
  buildAuraUserModel,
  updateMyProfileSchema,
} from '../models/user.model.js';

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

describe('AURA User Model', () => {
  it('normalizes a customer user with lowercase email and non-staff flags', () => {
    const model = buildAuraUserModel({
      authUser: { id: 'user-c1', email: '  Aditi@Example.COM ' },
      profile: {
        id: 'user-c1',
        email: 'Aditi@Example.COM',
        full_name: 'Aditi Rao',
        phone: '+91 9876543210',
        avatar_url: null,
        account_type: 'customer',
        is_active: true,
      },
      customerProfile: {
        id: 'cust-1',
        full_name: 'Aditi Rao',
        email: 'aditi@example.com',
        phone: '+91 9876543210',
        is_guest: false,
        is_active: true,
      },
    });

    expect(auraUserModelSchema.parse(model)).toEqual(model);
    expect(model.email).toBe('aditi@example.com');
    expect(model.account_type).toBe('customer');
    expect(model.is_staff).toBe(false);
    expect(model.is_owner).toBe(false);
    expect(model.customer_profile?.id).toBe('cust-1');
  });

  it('marks active owner staff correctly and disables is_staff when staff_profile is suspended', () => {
    const activeOwner = buildAuraUserModel({
      authUser: { id: 'user-o1', email: 'owner@aura.in' },
      profile: {
        id: 'user-o1',
        email: 'owner@aura.in',
        full_name: 'AURA Owner',
        account_type: 'staff',
        is_active: true,
      },
      roles: [
        { id: 'r1', code: 'owner', name: 'Owner' },
        { id: 'r1', code: 'owner', name: 'Owner' },
      ],
      permissions: ['products.read', 'products.read', 'roles.write'],
      staffProfile: {
        user_id: 'user-o1',
        department: 'Executive',
        job_title: 'Store Owner',
        status: 'active',
      },
    });

    expect(activeOwner.is_staff).toBe(true);
    expect(activeOwner.is_owner).toBe(true);
    expect(activeOwner.roles).toHaveLength(1);
    expect(activeOwner.permissions).toEqual(['products.read', 'roles.write']);

    const suspendedStaff = buildAuraUserModel({
      authUser: { id: 'user-s1', email: 'staff@aura.in' },
      profile: {
        id: 'user-s1',
        email: 'staff@aura.in',
        account_type: 'staff',
        is_active: true,
      },
      roles: [{ id: 'r2', code: 'catalog_mgr', name: 'Catalog Manager' }],
      staffProfile: {
        user_id: 'user-s1',
        status: 'suspended',
      },
    });

    expect(suspendedStaff.is_staff).toBe(false);
    expect(suspendedStaff.is_owner).toBe(false);
  });

  it('validates updateMyProfileSchema and blocks unsafe avatar URLs or empty payloads', () => {
    expect(
      updateMyProfileSchema.safeParse({
        full_name: 'Meera Shetty',
        phone: '+91 9845012345',
        avatar_url: 'https://cdn.aura.in/avatars/meera.png',
      }).success
    ).toBe(true);

    expect(updateMyProfileSchema.safeParse({}).success).toBe(false);
    expect(
      updateMyProfileSchema.safeParse({ avatar_url: 'javascript:alert(1)' }).success
    ).toBe(false);
    expect(updateMyProfileSchema.safeParse({ phone: 'abc' }).success).toBe(false);
  });

  it('GET /api/v1/auth/me uses get_my_user_context RPC when available', async () => {
    const mockPublicClient = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-1', email: 'owner@aura.in' } },
          error: null,
        }),
      },
    };
    const mockUserClient = {
      rpc: vi.fn().mockResolvedValue({
        data: {
          profile: {
            id: 'user-1',
            email: 'owner@aura.in',
            full_name: 'AURA Owner',
            phone: '+91 9845000000',
            avatar_url: '/aura-logo.png',
            account_type: 'staff',
            is_active: true,
          },
          staff_profile: {
            user_id: 'user-1',
            department: 'Executive',
            job_title: 'Store Owner',
            status: 'active',
          },
          customer_profile: null,
          roles: [{ id: 'r1', code: 'owner', name: 'Owner' }],
          permissions: ['products.read', 'roles.write'],
        },
        error: null,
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
      .set('Authorization', 'Bearer valid-jwt');

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      id: 'user-1',
      email: 'owner@aura.in',
      account_type: 'staff',
      is_staff: true,
      is_owner: true,
      staff_profile: { department: 'Executive', status: 'active' },
    });
    expect(res.body.data.roles).toEqual([{ id: 'r1', code: 'owner', name: 'Owner' }]);
  });

  it('PATCH /api/v1/auth/me updates profile fields and rejects invalid payloads', async () => {
    const updateSelectMaybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'user-1',
        email: 'user@aura.in',
        full_name: 'Updated Name',
        phone: '+91 9845011111',
        avatar_url: null,
        account_type: 'customer',
        is_active: true,
      },
      error: null,
    });

    const mockPublicClient = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-1', email: 'user@aura.in' } },
          error: null,
        }),
      },
    };
    const mockUserClient = {
      rpc: vi.fn().mockResolvedValue({
        data: {
          profile: {
            id: 'user-1',
            email: 'user@aura.in',
            full_name: 'Updated Name',
            phone: '+91 9845011111',
            avatar_url: null,
            account_type: 'customer',
            is_active: true,
          },
          staff_profile: null,
          customer_profile: null,
          roles: [],
          permissions: [],
        },
        error: null,
      }),
      from: vi.fn(() => ({
        update: () => ({
          eq: () => ({
            select: () => ({
              maybeSingle: updateSelectMaybeSingle,
            }),
          }),
        }),
      })),
    };

    const authMiddleware = createAuthMiddleware({
      getPublicClient: () => mockPublicClient,
      getUserClient: () => mockUserClient,
    });

    const app = createApp({
      config: testConfig,
      routesDeps: { auth: { authMiddleware } },
    });

    const badRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', 'Bearer valid-jwt')
      .send({ avatar_url: 'ftp://bad.example.com/a.png' });

    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe('VALIDATION_ERROR');

    const okRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', 'Bearer valid-jwt')
      .send({ full_name: 'Updated Name', phone: '+91 9845011111' });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.full_name).toBe('Updated Name');
    expect(okRes.body.data.user.account_type).toBe('customer');
  });
});
