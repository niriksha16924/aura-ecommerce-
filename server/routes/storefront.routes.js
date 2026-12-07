import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, NotFoundError, ValidationError } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createPublicSupabaseClient } from '../lib/supabase.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { enrichCatalogProduct, filterAndSortProducts } from '../lib/storefrontPricing.js';

const productQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(100).optional(),
  size: z.string().trim().max(60).optional(),
  color: z.string().trim().max(60).optional(),
  material: z.string().trim().max(60).optional(),
  style: z.string().trim().max(60).optional(),
  minPricePaise: z.coerce.number().int().min(0).optional(),
  maxPricePaise: z.coerce.number().int().min(0).optional(),
  inStock: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  featured: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  productType: z.enum(['physical', 'digital']).optional(),
  sort: z.enum(['featured', 'newest', 'price_asc', 'price_desc']).default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

const reviewCreateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().min(5).max(1500),
});

const trackOrderSchema = z.object({
  order_number: z.string().trim().min(3).max(40),
  contact: z.string().trim().min(3).max(150),
});

const supportRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(150),
  phone: z.string().trim().max(25).nullable().optional(),
  order_number: z.string().trim().max(40).nullable().optional(),
  subject: z.string().trim().min(3).max(180),
  message: z.string().trim().min(5).max(2000),
});

function throwMappedRpcError(error) {
  if (!error) return;
  if (error.code === 'P0001') {
    throw new ValidationError(error.message);
  }
  throw error;
}

export function createStorefrontRouter({
  getPublicClient = createPublicSupabaseClient,
  authMiddleware = createAuthMiddleware({ getPublicClient }),
} = {}) {
  const router = Router();

  function getClientOrFail() {
    const client = getPublicClient();
    if (!client) {
      throw new Error('Supabase server environment variables are not configured.');
    }
    return client;
  }

  router.get(
    '/config',
    asyncHandler(async (_req, res) => {
      const supabase = getClientOrFail();
      const { data, error } = await supabase.rpc('get_public_storefront_config');
      if (error) throw error;
      return sendSuccess(res, data || { store: null, shipping: null });
    })
  );

  router.get(
    '/home',
    asyncHandler(async (_req, res) => {
      const supabase = getClientOrFail();
      const [catRes, cfgRes, revRes, coupRes] = await Promise.all([
        supabase.rpc('get_storefront_catalog'),
        supabase.rpc('get_public_storefront_config'),
        supabase.rpc('get_published_reviews', { p_product_id: null, p_limit: 6 }),
        supabase.rpc('get_public_coupons'),
      ]);

      if (catRes.error) throw catRes.error;
      if (cfgRes.error) throw cfgRes.error;
      if (revRes.error) throw revRes.error;
      if (coupRes.error) throw coupRes.error;

      const catalog = catRes.data || { categories: [], banners: [], products: [] };
      const categories = catalog.categories || [];
      const categoryMap = new Map(categories.map((c) => [c.id, c]));
      const allProducts = (catalog.products || []).map((p) => enrichCatalogProduct(p, categoryMap));

      const featuredProducts = allProducts.filter((p) => p.is_featured).slice(0, 8);
      const displayFeatured =
        featuredProducts.length > 0 ? featuredProducts : allProducts.slice(0, 8);

      return sendSuccess(res, {
        config: cfgRes.data || { store: null, shipping: null },
        banners: catalog.banners || [],
        categories,
        featured_products: displayFeatured,
        latest_products: allProducts.slice(0, 8),
        reviews: revRes.data || [],
        coupons: coupRes.data || [],
      });
    })
  );

  router.get(
    '/categories',
    asyncHandler(async (_req, res) => {
      const supabase = getClientOrFail();
      const { data, error } = await supabase.rpc('get_storefront_catalog');
      if (error) throw error;

      const categories = data?.categories || [];
      const products = data?.products || [];
      const countByCat = new Map();
      for (const p of products) {
        countByCat.set(p.category_id, (countByCat.get(p.category_id) || 0) + 1);
      }

      return sendSuccess(res, {
        categories: categories.map((c) => ({
          ...c,
          product_count: countByCat.get(c.id) || 0,
        })),
      });
    })
  );

  router.get(
    '/products',
    validateQuery(productQuerySchema),
    asyncHandler(async (req, res) => {
      const supabase = getClientOrFail();
      const { data, error } = await supabase.rpc('get_storefront_catalog');
      if (error) throw error;

      const categories = data?.categories || [];
      const products = data?.products || [];
      const result = filterAndSortProducts(products, categories, req.validatedQuery);

      return sendSuccess(res, {
        products: result.items,
        categories,
        facets: result.facets,
        pagination: result.pagination,
      });
    })
  );

  router.get(
    '/products/:slug',
    asyncHandler(async (req, res) => {
      const supabase = getClientOrFail();
      const [catRes, cfgRes, taxRes, coupRes] = await Promise.all([
        supabase.rpc('get_storefront_catalog'),
        supabase.rpc('get_public_storefront_config'),
        supabase.rpc('get_confirmed_tax_rates'),
        supabase.rpc('get_public_coupons'),
      ]);

      if (catRes.error) throw catRes.error;
      if (cfgRes.error) throw cfgRes.error;
      if (taxRes.error) throw taxRes.error;
      if (coupRes.error) throw coupRes.error;

      const categories = catRes.data?.categories || [];
      const rawProducts = catRes.data?.products || [];
      const categoryMap = new Map(categories.map((c) => [c.id, c]));

      const targetRaw = rawProducts.find((p) => p.slug === req.params.slug);
      if (!targetRaw) {
        throw new NotFoundError('Product not found.');
      }

      const product = enrichCatalogProduct(targetRaw, categoryMap);

      const { data: reviews, error: revErr } = await supabase.rpc('get_published_reviews', {
        p_product_id: product.id,
        p_limit: 50,
      });
      if (revErr) throw revErr;

      const taxRate =
        cfgRes.data?.store?.tax_registration_status === 'registered' && product.tax_category_id
          ? (taxRes.data || []).find((tr) => tr.tax_category_id === product.tax_category_id) || null
          : null;

      const relatedProducts = rawProducts
        .filter((p) => p.id !== product.id && p.category_id === product.category_id)
        .slice(0, 4)
        .map((p) => enrichCatalogProduct(p, categoryMap));

      return sendSuccess(res, {
        product,
        tax_info: {
          registration_status: cfgRes.data?.store?.tax_registration_status || 'pending',
          applicable_rate: taxRate,
        },
        reviews: reviews || [],
        available_coupons: coupRes.data || [],
        related_products: relatedProducts,
        store: cfgRes.data?.store || null,
        shipping: cfgRes.data?.shipping || null,
      });
    })
  );

  router.post(
    '/products/:slug/reviews',
    authMiddleware.requireAuth,
    validateBody(reviewCreateSchema),
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { rating, title, body } = req.body;

      const { data: catData, error: catErr } = await supabase.rpc('get_storefront_catalog');
      if (catErr) throw catErr;
      const product = (catData?.products || []).find((p) => p.slug === req.params.slug);
      if (!product) throw new NotFoundError('Product not found.');

      const { data: customerId, error: custErr } = await supabase.rpc('ensure_my_customer_record');
      if (custErr) throw custErr;

      const [{ data: profile }, { data: deliveredOrders }] = await Promise.all([
        supabase.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle(),
        supabase
          .from('orders')
          .select('id, order_status, order_items(product_id)')
          .eq('customer_id', customerId)
          .eq('order_status', 'delivered'),
      ]);

      const verifiedOrder = (deliveredOrders || []).find((o) =>
        (o.order_items || []).some((oi) => oi.product_id === product.id)
      );

      const reviewerName =
        profile?.full_name?.trim() ||
        (profile?.email || user.email || 'AURA Customer').split('@')[0];

      const { data: review, error: revErr } = await supabase
        .from('reviews')
        .upsert(
          {
            product_id: product.id,
            customer_id: customerId,
            auth_user_id: user.id,
            order_id: verifiedOrder?.id || null,
            reviewer_name: reviewerName,
            rating,
            title: title || null,
            body,
            is_verified_purchase: Boolean(verifiedOrder),
            status: 'published',
          },
          { onConflict: 'product_id,auth_user_id' }
        )
        .select('*')
        .single();

      if (revErr) throw revErr;

      return sendSuccess(res, { review }, { statusCode: 201 });
    })
  );

  router.get(
    '/coupons/available',
    asyncHandler(async (_req, res) => {
      const supabase = getClientOrFail();
      const { data, error } = await supabase.rpc('get_public_coupons');
      if (error) throw error;
      return sendSuccess(res, { coupons: data || [] });
    })
  );

  router.post(
    '/orders/track',
    validateBody(trackOrderSchema),
    asyncHandler(async (req, res) => {
      const supabase = getClientOrFail();
      const { order_number, contact } = req.body;
      const { data, error } = await supabase.rpc('track_storefront_order', {
        p_order_number: order_number,
        p_contact: contact,
      });
      if (error) throwMappedRpcError(error);
      if (!data) {
        throw new NotFoundError('No order matched that order number and contact.');
      }
      return sendSuccess(res, { order: data });
    })
  );

  router.post(
    '/support',
    authMiddleware.optionalAuth,
    validateBody(supportRequestSchema),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const { name, email, phone, order_number, subject, message } = req.body;
      const { data: id, error } = await supabase.rpc('submit_support_request', {
        p_name: name,
        p_email: email,
        p_subject: subject,
        p_message: message,
        p_phone: phone || null,
        p_order_number: order_number || null,
      });
      if (error) throwMappedRpcError(error);
      return sendSuccess(res, { request_id: id }, { statusCode: 201 });
    })
  );

  return router;
}
