import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, NotFoundError, ValidationError } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { enrichCatalogProduct } from '../lib/storefrontPricing.js';

const addressSchema = z.object({
  label: z.string().trim().max(40).nullable().optional(),
  recipient_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postal_code: z.string().trim().min(4).max(16),
  country: z.string().trim().min(2).max(80).default('India'),
  is_default: z.boolean().default(false),
});

const wishlistItemSchema = z.object({
  product_id: z.string().uuid(),
  variant_id: z.string().uuid().nullable().optional(),
});

const cancellationSchema = z.object({
  reason: z.string().trim().min(4).max(500),
});

const returnSchema = z.object({
  request_type: z.enum(['return', 'exchange', 'refund_only']).default('return'),
  order_item_id: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(4).max(500),
  customer_notes: z.string().trim().max(800).nullable().optional(),
});

export function createCustomerRouter({ authMiddleware = createAuthMiddleware() } = {}) {
  const router = Router();
  router.use(authMiddleware.requireAuth);

  async function ensureCustomerId(supabase) {
    const { data, error } = await supabase.rpc('ensure_my_customer_record');
    if (error) throw error;
    return data;
  }

  // Addresses
  router.get(
    '/addresses',
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);

      const { data, error } = await supabase
        .from('customer_addresses')
        .select('*')
        .eq('customer_id', customerId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      return sendSuccess(res, { addresses: data || [] });
    })
  );

  router.post(
    '/addresses',
    validateBody(addressSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);
      const body = req.body;

      if (body.is_default) {
        await supabase
          .from('customer_addresses')
          .update({ is_default: false })
          .eq('customer_id', customerId);
      }

      const { data, error } = await supabase
        .from('customer_addresses')
        .insert({
          ...body,
          customer_id: customerId,
        })
        .select('*')
        .single();

      if (error) throw error;
      return sendSuccess(res, { address: data }, { statusCode: 201 });
    })
  );

  router.patch(
    '/addresses/:id',
    validateBody(addressSchema.partial()),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);

      if (req.body.is_default) {
        await supabase
          .from('customer_addresses')
          .update({ is_default: false })
          .eq('customer_id', customerId);
      }

      const { data, error } = await supabase
        .from('customer_addresses')
        .update(req.body)
        .eq('id', req.params.id)
        .eq('customer_id', customerId)
        .select('*')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new NotFoundError('Address not found.');
      return sendSuccess(res, { address: data });
    })
  );

  router.delete(
    '/addresses/:id',
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);

      const { error } = await supabase
        .from('customer_addresses')
        .delete()
        .eq('id', req.params.id)
        .eq('customer_id', customerId);

      if (error) throw error;
      return sendSuccess(res, { deleted: true });
    })
  );

  // Wishlist
  async function ensureWishlistId(supabase, userId) {
    const { data: existing, error: selErr } = await supabase
      .from('wishlists')
      .select('id')
      .eq('auth_user_id', userId)
      .maybeSingle();
    if (selErr) throw selErr;
    if (existing) return existing.id;

    const { data: created, error: insErr } = await supabase
      .from('wishlists')
      .insert({ auth_user_id: userId })
      .select('id')
      .single();
    if (insErr) throw insErr;
    return created.id;
  }

  router.get(
    '/wishlist',
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const wishlistId = await ensureWishlistId(supabase, user.id);

      const [itemsRes, catRes] = await Promise.all([
        supabase
          .from('wishlist_items')
          .select('id, product_id, variant_id, created_at')
          .eq('wishlist_id', wishlistId)
          .order('created_at', { ascending: false }),
        supabase.rpc('get_storefront_catalog'),
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (catRes.error) throw catRes.error;

      const categories = catRes.data?.categories || [];
      const categoryMap = new Map(categories.map((c) => [c.id, c]));
      const productMap = new Map((catRes.data?.products || []).map((p) => [p.id, p]));

      const items = (itemsRes.data || [])
        .map((wi) => {
          const raw = productMap.get(wi.product_id);
          if (!raw) return null;
          return {
            ...wi,
            product: enrichCatalogProduct(raw, categoryMap),
          };
        })
        .filter(Boolean);

      return sendSuccess(res, { wishlist_id: wishlistId, items });
    })
  );

  router.post(
    '/wishlist/items',
    validateBody(wishlistItemSchema),
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const wishlistId = await ensureWishlistId(supabase, user.id);

      const { data, error } = await supabase
        .from('wishlist_items')
        .upsert(
          {
            wishlist_id: wishlistId,
            product_id: req.body.product_id,
            variant_id: req.body.variant_id || null,
          },
          { onConflict: 'wishlist_id,product_id' }
        )
        .select('*')
        .single();

      if (error) throw error;
      return sendSuccess(res, { item: data }, { statusCode: 201 });
    })
  );

  router.delete(
    '/wishlist/items/:productId',
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const wishlistId = await ensureWishlistId(supabase, user.id);

      const { error } = await supabase
        .from('wishlist_items')
        .delete()
        .eq('wishlist_id', wishlistId)
        .eq('product_id', req.params.productId);

      if (error) throw error;
      return sendSuccess(res, { removed: true });
    })
  );

  // Orders & Post-Purchase Requests
  router.get(
    '/orders',
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);

      const { data, error } = await supabase
        .from('orders')
        .select(
          'id, order_number, order_status, payment_status, fulfillment_status, currency_code, subtotal_paise, discount_paise, shipping_paise, tax_paise, grand_total_paise, coupon_code_snapshot, placed_at, order_items(id, product_name_snapshot, sku_snapshot, quantity, line_total_paise)'
        )
        .eq('customer_id', customerId)
        .order('placed_at', { ascending: false });

      if (error) throw error;
      return sendSuccess(res, { orders: data || [] });
    })
  );

  router.get(
    '/orders/:orderNumber',
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);

      const { data: order, error } = await supabase
        .from('orders')
        .select(
          '*, order_items(*), order_status_history(*), payments(*), shipments(*), return_requests(*), cancellation_requests(*)'
        )
        .eq('customer_id', customerId)
        .eq('order_number', req.params.orderNumber)
        .maybeSingle();

      if (error) throw error;
      if (!order) throw new NotFoundError('Order not found.');

      return sendSuccess(res, { order });
    })
  );

  router.post(
    '/orders/:orderNumber/cancel',
    validateBody(cancellationSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);

      const { data: order, error: ordErr } = await supabase
        .from('orders')
        .select('id, order_status')
        .eq('customer_id', customerId)
        .eq('order_number', req.params.orderNumber)
        .maybeSingle();

      if (ordErr) throw ordErr;
      if (!order) throw new NotFoundError('Order not found.');

      if (!['pending', 'confirmed', 'processing'].includes(order.order_status)) {
        throw new ValidationError(
          `Cancellation requests are only allowed before shipping (current status: ${order.order_status}).`
        );
      }

      const { data: created, error: insErr } = await supabase
        .from('cancellation_requests')
        .insert({
          order_id: order.id,
          customer_id: customerId,
          reason: req.body.reason,
          status: 'requested',
        })
        .select('*')
        .single();

      if (insErr) throw insErr;
      return sendSuccess(res, { cancellation_request: created }, { statusCode: 201 });
    })
  );

  router.post(
    '/orders/:orderNumber/return',
    validateBody(returnSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const customerId = await ensureCustomerId(supabase);

      const { data: order, error: ordErr } = await supabase
        .from('orders')
        .select('id, order_status')
        .eq('customer_id', customerId)
        .eq('order_number', req.params.orderNumber)
        .maybeSingle();

      if (ordErr) throw ordErr;
      if (!order) throw new NotFoundError('Order not found.');

      if (!['delivered', 'return_requested'].includes(order.order_status)) {
        throw new ValidationError('Return requests are only eligible for delivered orders.');
      }

      const { data: created, error: insErr } = await supabase
        .from('return_requests')
        .insert({
          order_id: order.id,
          order_item_id: req.body.order_item_id || null,
          customer_id: customerId,
          request_type: req.body.request_type,
          reason: req.body.reason,
          customer_notes: req.body.customer_notes || null,
          status: 'requested',
        })
        .select('*')
        .single();

      if (insErr) throw insErr;
      return sendSuccess(res, { return_request: created }, { statusCode: 201 });
    })
  );

  // Notifications
  router.get(
    '/notifications',
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { data, error } = await supabase
        .from('customer_notifications')
        .select('*')
        .eq('auth_user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;
      return sendSuccess(res, { notifications: data || [] });
    })
  );

  router.patch(
    '/notifications/:id/read',
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { data, error } = await supabase
        .from('customer_notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', req.params.id)
        .eq('auth_user_id', user.id)
        .select('*')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new NotFoundError('Notification not found.');
      return sendSuccess(res, { notification: data });
    })
  );

  return router;
}
