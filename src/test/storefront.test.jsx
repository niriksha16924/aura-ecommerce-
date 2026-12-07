import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProductCard } from '../components/storefront/ProductCard';
import { ProductDetailPage } from '../pages/storefront/ProductDetailPage';

const mockAddToCart = vi.fn();
const mockToggleWishlist = vi.fn().mockResolvedValue({ wishlisted: true });

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null, session: null, isAuthorizedAdmin: false }),
}));

vi.mock('../context/StorefrontContext', () => ({
  useStorefront: () => ({
    store: { store_name: 'AURA', tagline: 'Own the room quietly.' },
    shipping: { is_active: false },
    categories: [],
    cartItems: [],
    cartCount: 0,
    cartSubtotalPaise: 0,
    addToCart: mockAddToCart,
    isWishlisted: () => false,
    toggleWishlist: mockToggleWishlist,
  }),
}));

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn().mockResolvedValue({
    product: {
      id: 'p1',
      name: 'Terracotta Fluted Vase',
      slug: 'terracotta-fluted-vase',
      sku: 'AUR-VAS-01',
      product_type: 'physical',
      has_variants: true,
      mrp_paise: 199900,
      selling_price_paise: 149900,
      category: { id: 'c1', name: 'Ceramic Vases', slug: 'ceramic-vases' },
      images: [
        { id: 'i1', variant_id: 'v1', storage_path: 'https://example.com/sand.jpg', alt_text: 'Sand', is_primary: true },
        { id: 'i2', variant_id: 'v2', storage_path: 'https://example.com/clay.jpg', alt_text: 'Clay', is_primary: false },
      ],
      variants: [
        {
          id: 'v1',
          sku: 'AUR-VAS-01-SND',
          title: 'Sand',
          mrp_paise: 199900,
          selling_price_paise: 149900,
          available_qty: 4,
          low_stock_threshold: 3,
          options: [{ option_type_code: 'color', option_type_name: 'Color', value: 'Sand' }],
        },
        {
          id: 'v2',
          sku: 'AUR-VAS-01-CLY',
          title: 'Terracotta',
          mrp_paise: 219900,
          selling_price_paise: 169900,
          available_qty: 8,
          low_stock_threshold: 3,
          options: [{ option_type_code: 'color', option_type_name: 'Color', value: 'Terracotta' }],
        },
      ],
      attributes: [{ id: 'a1', attr_key: 'Height', attr_value: '26 cm' }],
      stock: { available_qty: 12, low_stock_threshold: 3 },
      rating_summary: { average_rating: 0, review_count: 0 },
    },
    tax_info: { registration_status: 'pending', applicable_rate: null },
    reviews: [],
    available_coupons: [],
    related_products: [],
    store: { return_policy_note: '7-day damage return.' },
    shipping: { is_active: false },
  }),
}));

describe('Storefront UI Components', () => {
  it('renders ProductCard with genuine discount badge, INR price, and wishlist action', () => {
    render(
      <MemoryRouter>
        <ProductCard
          product={{
            id: 'p-card-1',
            name: 'Ivory Stoneware Vessel',
            slug: 'ivory-stoneware-vessel',
            has_variants: false,
            effective_mrp_paise: 200000,
            effective_price_paise: 150000,
            discount_percent: 25,
            in_stock: true,
            category: { name: 'Vases' },
            primary_image: { storage_path: 'https://example.com/v.jpg', alt_text: 'Vessel' },
          }}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Ivory Stoneware Vessel')).toBeInTheDocument();
    expect(screen.getByText('-25%')).toBeInTheDocument();
    expect(screen.getByText(/1,500\.00/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save ivory stoneware vessel to wishlist/i })).toBeInTheDocument();
  });

  it('ProductDetailPage switches variant pricing, SKU, and variant-specific image', async () => {
    render(
      <MemoryRouter initialEntries={['/product/terracotta-fluted-vase']}>
        <Routes>
          <Route path="/product/:slug" element={<ProductDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Terracotta Fluted Vase')).toBeInTheDocument();
    });

    expect(screen.getByText('SKU: AUR-VAS-01-SND')).toBeInTheDocument();
    expect(screen.getByText(/GST configuration pending/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Terracotta' }));

    expect(screen.getByText('SKU: AUR-VAS-01-CLY')).toBeInTheDocument();
    expect(screen.getByText(/1,699\.00/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Clay' })).toBeInTheDocument();
  });
});
