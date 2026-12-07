import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ValidationError } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';

const reportsQuerySchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional(),
});

/**
 * Aggregates real database records for sales, order status distribution,
 * product performance, and inventory health. Never fabricates metrics.
 */
export function buildReportsSummary({ orders = [], orderItems = [], inventory = [] }) {
  const statusBreakdown = {};
  const paymentBreakdown = {};
  const validOrderIds = new Set();

  let paidOrdersCount = 0;
  let paidSalesPaise = 0;
  let totalDiscountPaise = 0;
  let totalShippingPaise = 0;
  let totalTaxPaise = 0;

  for (const ord of orders) {
    statusBreakdown[ord.order_status] = (statusBreakdown[ord.order_status] || 0) + 1;
    paymentBreakdown[ord.payment_status] = (paymentBreakdown[ord.payment_status] || 0) + 1;

    if (ord.order_status !== 'cancelled') {
      validOrderIds.add(ord.id);
    }

    if (ord.payment_status === 'paid' && ord.order_status !== 'cancelled') {
      paidOrdersCount += 1;
      paidSalesPaise += Number(ord.grand_total_paise || 0);
      totalDiscountPaise += Number(ord.discount_paise || 0);
      totalShippingPaise += Number(ord.shipping_paise || 0);
      totalTaxPaise += Number(ord.tax_paise || 0);
    }
  }

  const productPerfMap = new Map();
  for (const item of orderItems) {
    if (!validOrderIds.has(item.order_id)) continue;
    const key = item.product_id || item.sku_snapshot || item.product_name_snapshot;
    const prev = productPerfMap.get(key) || {
      product_id: item.product_id || null,
      product_name: item.product_name_snapshot,
      sku: item.sku_snapshot,
      units_sold: 0,
      gross_revenue_paise: 0,
    };
    prev.units_sold += Number(item.quantity || 0);
    prev.gross_revenue_paise += Number(item.line_total_paise || 0);
    productPerfMap.set(key, prev);
  }

  const productPerformance = Array.from(productPerfMap.values()).sort(
    (a, b) => b.gross_revenue_paise - a.gross_revenue_paise || b.units_sold - a.units_sold
  );

  let totalOnHand = 0;
  let totalReserved = 0;
  let totalAvailable = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const row of inventory) {
    const onHand = Number(row.on_hand_qty || 0);
    const reserved = Number(row.reserved_qty || 0);
    const available = Number(row.available_qty ?? Math.max(onHand - reserved, 0));
    const threshold = Number(row.low_stock_threshold ?? 5);

    totalOnHand += onHand;
    totalReserved += reserved;
    totalAvailable += available;
    if (available <= 0) outOfStockCount += 1;
    else if (available <= threshold) lowStockCount += 1;
  }

  return {
    sales: {
      totalOrders: orders.length,
      paidOrdersCount,
      verifiedPaidSalesPaise: paidOrdersCount > 0 ? paidSalesPaise : null,
      averagePaidOrderValuePaise:
        paidOrdersCount > 0 ? Math.round(paidSalesPaise / paidOrdersCount) : null,
      totalDiscountPaise: paidOrdersCount > 0 ? totalDiscountPaise : null,
      totalShippingPaise: paidOrdersCount > 0 ? totalShippingPaise : null,
      totalTaxPaise: paidOrdersCount > 0 ? totalTaxPaise : null,
      orderStatusBreakdown: statusBreakdown,
      paymentStatusBreakdown: paymentBreakdown,
    },
    productPerformance,
    inventory: {
      trackedSkus: inventory.length,
      totalOnHand,
      totalReserved,
      totalAvailable,
      lowStockCount,
      outOfStockCount,
    },
  };
}

export function createAdminReportsRouter({ authMiddleware = createAuthMiddleware() } = {}) {
  const router = Router();

  router.get(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requireAdminPermission('reports.read'),
    validateQuery(reportsQuerySchema),
    asyncHandler(async (req, res) => {
      const { from, to } = req.validatedQuery;
      if (from && to && from > to) {
        throw new ValidationError('"from" date cannot be after "to" date.');
      }

      const { supabase } = req.auth;

      let ordersQuery = supabase
        .from('orders')
        .select(
          'id, order_status, payment_status, grand_total_paise, discount_paise, shipping_paise, tax_paise, placed_at'
        );

      if (from) ordersQuery = ordersQuery.gte('placed_at', `${from}T00:00:00.000Z`);
      if (to) ordersQuery = ordersQuery.lte('placed_at', `${to}T23:59:59.999Z`);

      const [ordersRes, itemsRes, invRes] = await Promise.all([
        ordersQuery,
        supabase
          .from('order_items')
          .select('order_id, product_id, product_name_snapshot, sku_snapshot, quantity, line_total_paise'),
        supabase
          .from('inventory')
          .select('id, on_hand_qty, reserved_qty, available_qty, low_stock_threshold'),
      ]);

      if (ordersRes.error) throw ordersRes.error;
      if (itemsRes.error) throw itemsRes.error;
      if (invRes.error) throw invRes.error;

      const summary = buildReportsSummary({
        orders: ordersRes.data || [],
        orderItems: itemsRes.data || [],
        inventory: invRes.data || [],
      });

      return sendSuccess(res, {
        filters: { from: from || null, to: to || null },
        ...summary,
      });
    })
  );

  return router;
}
