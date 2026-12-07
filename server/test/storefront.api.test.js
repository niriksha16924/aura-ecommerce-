import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { computeCheckoutQuote, filterAndSortProducts } from '../lib/storefrontPricing.js';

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

const sampleCategories = [
  { id: 'cat-root', parent_id: null, name: 'Vases', slug: 'vases', display_order: 1 },
  { id: 'cat-sub', parent_id: 'cat-root', name: 'Ceramic Vases', slug: 'ceramic-vases', display_order: 2 },
];

const sampleProducts = [
  {
    id: 'prod-1',
    category_id: 'cat-sub',
    tax_category_id: 'tax-1',
    name: 'Udupi Matte Ceramic Vase',
    slug: 'udupi-matte-ceramic-vase',
    sku: 'AUR-VAS-001',
    product_type: 'physical',
    mrp_paise: 199900,
    selling_price_paise: 149900,
    has_variants: true,
    is_featured: true,
    created_at: '2026-12-01T10:00:00Z',
    attributes: [{ id: 'a1', attr_key: 'Material', attr_value: 'Stoneware', display_order: 1 }],
    images: [
      { id: 'img-1', variant_id: null, storage_path: 'products/vase-main.jpg', alt_text: 'Main', is_primary: true },
      { id: 'img-2', variant_id: 'var-ivory', storage_path: 'products/vase-ivory.jpg', alt_text: 'Ivory', is_primary: false },
    ],
    variants: [
      {
        id: 'var-ivory',
        sku: 'AUR-VAS-001-IVR',
        title: 'Ivory / Medium',
        mrp_paise: 199900,
        selling_price_paise: 149900,
        available_qty: 6,
        low_stock_threshold: 3,
        options: [
          { option_type_code: 'color', option_type_name: 'Color', value: 'Ivory' },
          { option_type_code: 'size', option_type_name: 'Size', value: 'Medium' },
        ],
      },
      {
        id: 'var-clay',
        sku: 'AUR-VAS-001-CLY',
        title: 'Terracotta / Large',
        mrp_paise: 249900,
        selling_price_paise: 189900,
        available_qty: 0,
        low_stock_threshold: 3,
        options: [
          { option_type_code: 'color', option_type_name: 'Color', value: 'Terracotta' },
          { option_type_code: 'size', option_type_name: 'Size', value: 'Large' },
        ],
      },
    ],
    stock: { available_qty: 6, low_stock_threshold: 3 },
  },
];

describe('Storefront Pricing, Catalogue Filtering & APIs', () => {
  it('filters products by parent category slug and variant color facet', () => {
    const res = filterAndSortProducts(sampleProducts, sampleCategories, {
      category: 'vases',
      color: 'Ivory',
      inStock: true,
    });

    expect(res.items).toHaveLength(1);
    expect(res.items[0].discount_percent).toBe(25);
    expect(res.facets.colors).toEqual(['Ivory', 'Terracotta']);
  });

  it('computes server-verified checkout quote with coupon, shipping, and registered GST split', () => {
    const quote = computeCheckoutQuote({
      requestedItems: [{ product_id: 'prod-1', variant_id: 'var-ivory', quantity: 2 }],
      catalogProducts: sampleProducts,
      storeSettings: { business_state: 'Karnataka', tax_registration_status: 'registered' },
      shippingSettings: { is_active: true, fixed_fee_paise: 15000, free_shipping_threshold_paise: 500000 },
      taxRates: [{ tax_category_id: 'tax-1', cgst_bps: 600, sgst_bps: 600, igst_bps: 1200 }],
      coupon: {
        id: 'c1',
        code: 'AURA10',
        discount_type: 'percentage',
        discount_value: 10,
        max_discount_paise: null,
        min_order_paise: 100000,
        eligible_product_ids: [],
        eligible_category_ids: [],
      },
      shippingState: 'Karnataka',
    });

    expect(quote.subtotal_paise).toBe(299800);
    expect(quote.discount_paise).toBe(29980);
    expect(quote.shipping_paise).toBe(15000);
    expect(quote.is_intrastate).toBe(true);
    expect(quote.cgst_paise).toBe(16189);
    expect(quote.sgst_paise).toBe(16189);
    expect(quote.igst_paise).toBe(0);
    expect(quote.grand_total_paise).toBe(299800 - 29980 + 15000 + 16189 + 16189);
  });

  it('rejects checkout quote when requested quantity exceeds available stock', () => {
    expect(() =>
      computeCheckoutQuote({
        requestedItems: [{ product_id: 'prod-1', variant_id: 'var-clay', quantity: 1 }],
        catalogProducts: sampleProducts,
        storeSettings: { tax_registration_status: 'pending' },
        shippingSettings: { is_active: false },
      })
    ).toThrow(/out of stock/i);
  });

  it('GET /api/v1/storefront/products and POST /api/v1/checkout/quote work via Express API', async () => {
    const mockPublicClient = {
      rpc: vi.fn((fn) => {
        if (fn === 'get_storefront_catalog') {
          return Promise.resolve({
            data: { categories: sampleCategories, banners: [], products: sampleProducts },
            error: null,
          });
        }
        if (fn === 'get_public_storefront_config') {
          return Promise.resolve({
            data: {
              store: { store_name: 'AURA', business_state: 'Karnataka', tax_registration_status: 'pending' },
              shipping: { is_active: false, fixed_fee_paise: null },
            },
            error: null,
          });
        }
        if (fn === 'get_confirmed_tax_rates') {
          return Promise.resolve({ data: [], error: null });
        }
        return Promise.resolve({ data: null, error: null });
      }),
    };

    const authMw = createAuthMiddleware({ getPublicClient: () => mockPublicClient });
    const app = createApp({
      config: testConfig,
      routesDeps: {
        storefront: { getPublicClient: () => mockPublicClient, authMiddleware: authMw },
        checkout: { authMiddleware: authMw },
      },
    });

    const listRes = await request(app).get('/api/v1/storefront/products?category=vases');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.products).toHaveLength(1);
    expect(listRes.body.data.products[0].cost_price_paise).toBeUndefined();

    const quoteRes = await request(app)
      .post('/api/v1/checkout/quote')
      .send({ items: [{ product_id: 'prod-1', variant_id: 'var-ivory', quantity: 1 }] });

    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.quote.subtotal_paise).toBe(149900);
    expect(quoteRes.body.data.quote.tax_paise).toBe(0);
    expect(quoteRes.body.data.quote.tax_registered).toBe(false);
  });

  it('GET /api/v1/customer/orders rejects unauthenticated access with 401', async () => {
    const app = createApp({ config: testConfig });
    const res = await request(app).get('/api/v1/customer/orders');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
