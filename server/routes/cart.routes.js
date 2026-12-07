import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ValidationError } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const upsertCartItemSchema = z.object({
  product_id: z.string().uuid(),
  variant_id: z.string().uuid().nullable().optional(),
  quantity: z.number().int().min(1).max(50),
});

const patchCartItemSchema = z.object({
  variant_id: z.string().uuid().nullable().optional(),
  quantity: z.number().int().min(1).max(50),
});

const mergeCartSchema = z.object({
  guest_token: z.string().trim().min(8).max(120).optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        variant_id: z.string().uuid().nullable().optional(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .max(50)
    .optional(),
});

function resolveGuestToken(req) {
  const headerToken = req.headers['x-aura-guest-token'];
  const queryToken = req.query?.guest_token;
  const raw = typeof headerToken === 'string' ? headerToken : typeof queryToken === 'string' ? queryToken : '';
  return raw.trim() || null;
}

function throwMappedRpcError(error) {
  if (!error) return;
  if (error.code === 'P0001') {
    throw new ValidationError(error.message);
  }
  throw error;
}

export function createCartRouter({ authMiddleware = createAuthMiddleware() } = {}) {
  const router = Router();

  router.get(
    '/',
    authMiddleware.optionalAuth,
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const guestToken = resolveGuestToken(req);

      if (!user && (!guestToken || guestToken.length < 8)) {
        return sendSuccess(res, { cart_id: null, items: [] });
      }

      const { data, error } = await supabase.rpc('manage_storefront_cart', {
        p_action: 'get',
        p_guest_token: guestToken,
      });
      if (error) throwMappedRpcError(error);

      return sendSuccess(res, data || { cart_id: null, items: [] });
    })
  );

  router.post(
    '/items',
    authMiddleware.optionalAuth,
    validateBody(upsertCartItemSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const guestToken = resolveGuestToken(req);
      const { product_id, variant_id, quantity } = req.body;

      const { data, error } = await supabase.rpc('manage_storefront_cart', {
        p_action: 'upsert',
        p_guest_token: guestToken,
        p_product_id: product_id,
        p_variant_id: variant_id || null,
        p_quantity: quantity,
      });
      if (error) throwMappedRpcError(error);

      return sendSuccess(res, data);
    })
  );

  router.patch(
    '/items/:productId',
    authMiddleware.optionalAuth,
    validateBody(patchCartItemSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const guestToken = resolveGuestToken(req);
      const { variant_id, quantity } = req.body;

      const { data, error } = await supabase.rpc('manage_storefront_cart', {
        p_action: 'upsert',
        p_guest_token: guestToken,
        p_product_id: req.params.productId,
        p_variant_id: variant_id || null,
        p_quantity: quantity,
      });
      if (error) throwMappedRpcError(error);

      return sendSuccess(res, data);
    })
  );

  router.delete(
    '/items/:productId',
    authMiddleware.optionalAuth,
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const guestToken = resolveGuestToken(req);
      const variantId = typeof req.query?.variant_id === 'string' && req.query.variant_id.trim()
        ? req.query.variant_id.trim()
        : null;

      const { data, error } = await supabase.rpc('manage_storefront_cart', {
        p_action: 'remove',
        p_guest_token: guestToken,
        p_product_id: req.params.productId,
        p_variant_id: variantId,
      });
      if (error) throwMappedRpcError(error);

      return sendSuccess(res, data);
    })
  );

  router.post(
    '/clear',
    authMiddleware.optionalAuth,
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const guestToken = resolveGuestToken(req);

      const { data, error } = await supabase.rpc('manage_storefront_cart', {
        p_action: 'clear',
        p_guest_token: guestToken,
      });
      if (error) throwMappedRpcError(error);

      return sendSuccess(res, data);
    })
  );

  router.post(
    '/merge',
    authMiddleware.requireAuth,
    validateBody(mergeCartSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const guestToken = req.body.guest_token || resolveGuestToken(req);

      const { data, error } = await supabase.rpc('manage_storefront_cart', {
        p_action: 'merge',
        p_guest_token: guestToken,
        p_items: req.body.items || null,
      });
      if (error) throwMappedRpcError(error);

      return sendSuccess(res, data);
    })
  );

  return router;
}
