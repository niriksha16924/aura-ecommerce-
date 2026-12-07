import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ValidationError } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { computeCheckoutQuote } from '../lib/storefrontPricing.js';

const checkoutItemSchema = z.object({
  product_id: z.string().uuid(),
  variant_id: z.string().uuid().nullable().optional(),
  quantity: z.number().int().min(1).max(50),
});

const addressSnapshotSchema = z.object({
  recipient_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postal_code: z.string().trim().min(4).max(16),
  country: z.string().trim().min(2).max(80).default('India'),
});

const quoteSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(50),
  coupon_code: z.string().trim().max(40).nullable().optional(),
  shipping_state: z.string().trim().max(100).optional(),
});

const placeOrderSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(50),
  customer_name: z.string().trim().min(2).max(120),
  customer_email: z.string().trim().email().max(150),
  customer_phone: z.string().trim().min(7).max(20),
  shipping_address: addressSnapshotSchema,
  billing_address: addressSnapshotSchema.nullable().optional(),
  coupon_code: z.string().trim().max(40).nullable().optional(),
  payment_preference: z.enum(['payment_pending', 'cod_pending']).default('payment_pending'),
  guest_token: z.string().trim().max(120).nullable().optional(),
});

function throwMappedRpcError(error) {
  if (!error) return;
  if (error.code === 'P0001') {
    throw new ValidationError(error.message);
  }
  throw error;
}

export function createCheckoutRouter({ authMiddleware = createAuthMiddleware() } = {}) {
  const router = Router();

  router.post(
    '/quote',
    authMiddleware.optionalAuth,
    validateBody(quoteSchema),
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { items, coupon_code, shipping_state } = req.body;

      let customerId = null;
      if (user) {
        const { data: cid } = await supabase.rpc('current_customer_id');
        customerId = cid || null;
      }

      const [catRes, cfgRes, taxRes, coupRes] = await Promise.all([
        supabase.rpc('get_storefront_catalog'),
        supabase.rpc('get_public_storefront_config'),
        supabase.rpc('get_confirmed_tax_rates'),
        coupon_code
          ? supabase.rpc('validate_coupon_for_checkout', {
              p_coupon_code: coupon_code,
              p_customer_id: customerId,
            })
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (catRes.error) throw catRes.error;
      if (cfgRes.error) throw cfgRes.error;
      if (taxRes.error) throw taxRes.error;
      if (coupRes.error) throwMappedRpcError(coupRes.error);

      const quote = computeCheckoutQuote({
        requestedItems: items,
        catalogProducts: catRes.data?.products || [],
        storeSettings: cfgRes.data?.store || {},
        shippingSettings: cfgRes.data?.shipping || {},
        taxRates: taxRes.data || [],
        coupon: coupRes.data || null,
        shippingState: shipping_state || '',
      });

      return sendSuccess(res, { quote });
    })
  );

  router.post(
    '/place-order',
    authMiddleware.optionalAuth,
    validateBody(placeOrderSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const {
        items,
        customer_name,
        customer_email,
        customer_phone,
        shipping_address,
        billing_address,
        coupon_code,
        payment_preference,
        guest_token,
      } = req.body;

      const { data, error } = await supabase.rpc('place_customer_order', {
        p_items: items,
        p_customer_name: customer_name,
        p_customer_email: customer_email,
        p_customer_phone: customer_phone,
        p_shipping_address: shipping_address,
        p_billing_address: billing_address || null,
        p_coupon_code: coupon_code || null,
        p_payment_preference: payment_preference,
        p_guest_token: guest_token || null,
      });

      if (error) throwMappedRpcError(error);

      return sendSuccess(res, { order: data }, { statusCode: 201 });
    })
  );

  return router;
}
