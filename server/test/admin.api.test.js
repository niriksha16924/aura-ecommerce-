import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { buildReportsSummary } from '../routes/admin.reports.routes.js';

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

function makeAdminApp({ allowedPermissions = [], supabaseMock }) {
  const authMiddleware = createAuthMiddleware({
    getPublicClient: () => ({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'admin-1', email: 'owner@aura.in' } },
          error: null,
        }),
      },
    }),
    getUserClient: () => ({
      rpc: vi.fn((fn, args) => {
        if (fn === 'has_admin_permission') {
          return Promise.resolve({
            data: allowedPermissions.includes(args?.p_permission_code),
            error: null,
          });
        }
        return supabaseMock.rpc ? supabaseMock.rpc(fn, args) : Promise.resolve({ data: null, error: null });
      }),
      from: supabaseMock.from,
    }),
  });

  return createApp({
    config: testConfig,
    routesDeps: {
      admin: {
        payments: { authMiddleware },
        returns: { authMiddleware },
        reports: { authMiddleware },
      },
    },
  });
}

describe('Phase 2 Admin APIs (Payments, Returns, Reports)', () => {
  it('blocks unauthorized users from payments, returns, and reports with 403', async () => {
    const app = makeAdminApp({ allowedPermissions: [], supabaseMock: { from: vi.fn() } });

    const [pRes, rRes, repRes] = await Promise.all([
      request(app).get('/api/v1/admin/payments').set('Authorization', 'Bearer tok'),
      request(app).get('/api/v1/admin/returns').set('Authorization', 'Bearer tok'),
      request(app).get('/api/v1/admin/reports').set('Authorization', 'Bearer tok'),
    ]);

    expect(pRes.status).toBe(403);
    expect(rRes.status).toBe(403);
    expect(repRes.status).toBe(403);
  });

  it('rejects refund creation when amount exceeds order grand total', async () => {
    const app = makeAdminApp({
      allowedPermissions: ['payments.write'],
      supabaseMock: {
        from: vi.fn(() => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: '11111111-1111-1111-1111-111111111111', order_number: 'AURA-1', grand_total_paise: 150000 },
                error: null,
              }),
            }),
          }),
        })),
      },
    });

    const res = await request(app)
      .post('/api/v1/admin/payments/refunds')
      .set('Authorization', 'Bearer tok')
      .send({
        order_id: '11111111-1111-1111-1111-111111111111',
        amount_paise: 200000,
        reason: 'Over-refund attempt',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('blocks transitioning a processed refund back to pending (409)', async () => {
    const app = makeAdminApp({
      allowedPermissions: ['payments.write'],
      supabaseMock: {
        from: vi.fn(() => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: 'ref-1', status: 'processed', order_id: 'ord-1' },
                error: null,
              }),
            }),
          }),
        })),
      },
    });

    const res = await request(app)
      .patch('/api/v1/admin/payments/refunds/ref-1')
      .set('Authorization', 'Bearer tok')
      .send({ status: 'pending' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('updates return request review status and writes audit log', async () => {
    const rpcSpy = vi.fn().mockResolvedValue({ data: 'log-1', error: null });
    const app = makeAdminApp({
      allowedPermissions: ['returns.write'],
      supabaseMock: {
        rpc: rpcSpy,
        from: vi.fn(() => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: 'ret-1', status: 'requested', order_id: 'ord-1' },
                error: null,
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              select: () => ({
                single: async () => ({
                  data: { id: 'ret-1', status: 'approved', admin_notes: 'Approved after photo check' },
                  error: null,
                }),
              }),
            }),
          }),
        })),
      },
    });

    const res = await request(app)
      .patch('/api/v1/admin/returns/requests/ret-1')
      .set('Authorization', 'Bearer tok')
      .send({ status: 'approved', admin_notes: 'Approved after photo check' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('approved');
    expect(rpcSpy).toHaveBeenCalledWith(
      'record_activity_log',
      expect.objectContaining({ p_action: 'return_request.review' })
    );
  });

  it('aggregates genuine reports accurately and returns null sales when zero paid orders exist', () => {
    const empty = buildReportsSummary({ orders: [], orderItems: [], inventory: [] });
    expect(empty.sales.verifiedPaidSalesPaise).toBeNull();
    expect(empty.sales.averagePaidOrderValuePaise).toBeNull();
    expect(empty.productPerformance).toEqual([]);

    const populated = buildReportsSummary({
      orders: [
        { id: 'o1', order_status: 'delivered', payment_status: 'paid', grand_total_paise: 149900, discount_paise: 10000, shipping_paise: 0, tax_paise: 0 },
        { id: 'o2', order_status: 'cancelled', payment_status: 'paid', grand_total_paise: 50000, discount_paise: 0, shipping_paise: 0, tax_paise: 0 },
      ],
      orderItems: [
        { order_id: 'o1', product_id: 'p1', product_name_snapshot: 'Fluted Ceramic Vase', sku_snapshot: 'AURA-V1', quantity: 2, line_total_paise: 149900 },
        { order_id: 'o2', product_id: 'p1', product_name_snapshot: 'Fluted Ceramic Vase', sku_snapshot: 'AURA-V1', quantity: 1, line_total_paise: 50000 },
      ],
      inventory: [
        { on_hand_qty: 10, reserved_qty: 2, available_qty: 8, low_stock_threshold: 5 },
        { on_hand_qty: 3, reserved_qty: 0, available_qty: 3, low_stock_threshold: 5 },
        { on_hand_qty: 0, reserved_qty: 0, available_qty: 0, low_stock_threshold: 5 },
      ],
    });

    expect(populated.sales.paidOrdersCount).toBe(1);
    expect(populated.sales.verifiedPaidSalesPaise).toBe(149900);
    expect(populated.productPerformance).toHaveLength(1);
    expect(populated.productPerformance[0].units_sold).toBe(2);
    expect(populated.inventory).toEqual({
      trackedSkus: 3,
      totalOnHand: 13,
      totalReserved: 2,
      totalAvailable: 11,
      lowStockCount: 1,
      outOfStockCount: 1,
    });
  });

  it('rejects invalid report date range (from > to) with 400', async () => {
    const app = makeAdminApp({
      allowedPermissions: ['reports.read'],
      supabaseMock: { from: vi.fn() },
    });

    const res = await request(app)
      .get('/api/v1/admin/reports?from=2026-12-10&to=2026-12-01')
      .set('Authorization', 'Bearer tok');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
