import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Headphones,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Truck,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaiseToINR } from '../../lib/formatters';
import { useStorefront } from '../../context/StorefrontContext';
import { StorageImage } from '../../components/ui/StorageImage';
import { ProductCard } from '../../components/storefront/ProductCard';
import { ErrorAlert, LoadingState } from '../../components/ui/StateViews';

export function HomePage() {
  const { store, shipping } = useStorefront();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/storefront/home')
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Unable to load storefront catalogue.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeStore = data?.config?.store || store;
  const activeShipping = data?.config?.shipping || shipping;
  const banners = data?.banners || [];
  const heroBanner = banners[0] || null;
  const campaignBanner = banners[1] || null;
  const categories = (data?.categories || []).filter((c) => !c.parent_id).slice(0, 6);
  const featuredProducts = data?.featured_products || [];
  const coupons = data?.coupons || [];
  const reviews = data?.reviews || [];

  const deliverySubtext = activeShipping?.is_active && activeShipping?.fixed_fee_paise !== null
    ? activeShipping.free_shipping_threshold_paise
      ? `Free above ${formatPaiseToINR(activeShipping.free_shipping_threshold_paise)}`
      : `Flat ${formatPaiseToINR(activeShipping.fixed_fee_paise)} across India`
    : 'Courier details in Shipping Policy';

  return (
    <div>
      {/* 1. Split Editorial Hero */}
      <section className="border-b border-aura-border bg-aura-warm-white">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10 lg:py-16">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-aura-burgundy">
              {activeStore?.store_name || 'AURA'} Home Décor
            </p>
            <h1 className="mt-3 font-serif text-4xl font-semibold leading-[1.06] text-aura-charcoal sm:text-5xl lg:text-[56px]">
              {heroBanner?.title || 'Own the room quietly.'}
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-aura-muted">
              {heroBanner?.subtitle ||
                activeStore?.business_description ||
                'Tactile ceramic vases and considered decorative accents crafted to bring warmth and calm to modern Indian homes.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to={heroBanner?.link_target || '/shop'}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-aura-burgundy px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-aura-burgundy-hover"
              >
                <span>Shop Collection</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/inspiration"
                className="inline-flex min-h-[46px] items-center rounded-full border border-aura-border bg-aura-cream px-6 py-2.5 text-sm font-semibold text-aura-charcoal transition-colors hover:border-aura-burgundy hover:text-aura-burgundy"
              >
                Explore Styling
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-aura-border bg-aura-blush/50 shadow-card">
              {heroBanner?.desktop_image_path ? (
                <StorageImage
                  path={heroBanner.desktop_image_path}
                  alt={heroBanner.alt_text || heroBanner.title}
                  className="aspect-[4/3] w-full object-cover lg:aspect-[16/11]"
                />
              ) : (
                <div className="flex aspect-[4/3] flex-col items-center justify-center bg-gradient-to-br from-aura-blush/70 via-aura-cream to-aura-sand/40 p-8 text-center lg:aspect-[16/11]">
                  <img
                    src="/aura-logo.png"
                    alt="AURA Home Décor"
                    className="h-24 w-auto object-contain"
                  />
                  <p className="mt-4 font-serif text-2xl font-semibold text-aura-charcoal">
                    Warm Editorial Luxury
                  </p>
                  <p className="mt-2 max-w-sm text-sm text-aura-muted">
                    {activeStore?.tagline || 'Own the room quietly.'} —{' '}
                    {activeStore?.business_city || 'Udupi'},{' '}
                    {activeStore?.business_state || 'Karnataka'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Service Assurance Strip */}
      <section className="border-b border-aura-border bg-aura-blush/45">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-4 lg:px-10">
          <Link
            to="/policies/shipping"
            className="flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-aura-warm-white/70"
          >
            <Truck className="mt-0.5 h-5 w-5 shrink-0 text-aura-burgundy" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-aura-charcoal">Pan-India Delivery</p>
              <p className="text-xs text-aura-muted">{deliverySubtext}</p>
            </div>
          </Link>

          <Link
            to="/checkout"
            className="flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-aura-warm-white/70"
          >
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-aura-burgundy" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-aura-charcoal">Verified Pricing</p>
              <p className="text-xs text-aura-muted">Server-checked totals & stock</p>
            </div>
          </Link>

          <Link
            to="/policies/returns"
            className="flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-aura-warm-white/70"
          >
            <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-aura-burgundy" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-aura-charcoal">Returns & Cancellations</p>
              <p className="text-xs text-aura-muted">Clear post-order request flow</p>
            </div>
          </Link>

          <Link
            to="/contact"
            className="flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-aura-warm-white/70"
          >
            <Headphones className="mt-0.5 h-5 w-5 shrink-0 text-aura-burgundy" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-aura-charcoal">Customer Support</p>
              <p className="text-xs text-aura-muted">
                {activeStore?.support_hours || 'Reach us via support form'}
              </p>
            </div>
          </Link>
        </div>
      </section>

      {error ? (
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10">
          <ErrorAlert message={error} />
        </div>
      ) : null}

      {loading ? (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
          <LoadingState message="Curating AURA collections..." />
        </div>
      ) : (
        <>
          {/* 3. Shop by Category */}
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-10">
            <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
              <div>
                <h2 className="font-serif text-3xl font-semibold text-aura-charcoal">
                  Shop by Category
                </h2>
                <p className="mt-1 text-sm text-aura-muted">
                  Explore home accents organized by material and silhouette.
                </p>
              </div>
              <Link
                to="/shop"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-aura-burgundy hover:underline"
              >
                <span>View all pieces</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {categories.length === 0 ? (
              <div className="mt-8 rounded-xl border border-dashed border-aura-border bg-aura-warm-white p-8 text-center">
                <p className="font-serif text-lg font-medium text-aura-charcoal">
                  Catalogue categories will appear here once published in AURA Admin.
                </p>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {categories.map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/category/${cat.slug}`}
                    className="group overflow-hidden rounded-xl border border-aura-border bg-aura-warm-white shadow-card transition-shadow hover:shadow-md"
                  >
                    <div className="aspect-square overflow-hidden bg-aura-cream">
                      <StorageImage
                        path={cat.image_path}
                        alt={cat.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="px-3 py-3 text-center">
                      <p className="text-sm font-medium text-aura-charcoal group-hover:text-aura-burgundy">
                        {cat.name}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* 4. Deep Burgundy Campaign Banner */}
          <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
            <div className="grid items-center overflow-hidden rounded-2xl bg-aura-burgundy-deep text-white lg:grid-cols-12">
              <div className="p-8 sm:p-12 lg:col-span-6">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-aura-sand">
                  Curated Edit
                </p>
                <h2 className="mt-2 font-serif text-3xl font-semibold leading-tight sm:text-4xl">
                  {campaignBanner?.title || 'Sculptural Ceramics & Table Accents'}
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-aura-blush/90">
                  {campaignBanner?.subtitle ||
                    'Designed to anchor console tables, bookshelves, and sunlit corners without visual clutter.'}
                </p>
                <Link
                  to={campaignBanner?.link_target || '/shop'}
                  className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-aura-cream px-6 py-2.5 text-sm font-semibold text-aura-burgundy transition-colors hover:bg-aura-warm-white"
                >
                  <span>Explore the Edit</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="lg:col-span-6">
                {campaignBanner?.desktop_image_path ? (
                  <StorageImage
                    path={campaignBanner.desktop_image_path}
                    alt={campaignBanner.alt_text || campaignBanner.title}
                    className="h-64 w-full object-cover lg:h-80"
                  />
                ) : (
                  <div className="flex h-64 items-center justify-center bg-aura-burgundy/40 p-8 text-center lg:h-80">
                    <div>
                      <Sparkles className="mx-auto h-8 w-8 text-aura-gold" aria-hidden="true" />
                      <p className="mt-3 font-serif text-xl text-aura-warm-white">
                        {activeStore?.tagline || 'Own the room quietly.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 5. Featured Products */}
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-10">
            <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
              <div>
                <h2 className="font-serif text-3xl font-semibold text-aura-charcoal">
                  Featured Pieces
                </h2>
                <p className="mt-1 text-sm text-aura-muted">
                  Real-time pricing and stock availability from our AURA studio.
                </p>
              </div>
              <Link
                to="/shop"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-aura-burgundy hover:underline"
              >
                <span>Shop All</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {featuredProducts.length === 0 ? (
              <div className="mt-8 rounded-xl border border-dashed border-aura-border bg-aura-warm-white p-10 text-center">
                <p className="font-serif text-lg font-medium text-aura-charcoal">
                  No active products published yet
                </p>
                <p className="mt-1 text-sm text-aura-muted">
                  Publish products with status &ldquo;active&rdquo; in AURA Admin to display them here.
                </p>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                {featuredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </section>

          {/* 6. Active Coupons & Offers */}
          {coupons.length > 0 ? (
            <section className="border-y border-aura-border bg-aura-warm-white">
              <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
                <div className="flex items-center gap-2 text-aura-burgundy">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                  <h2 className="font-serif text-2xl font-semibold text-aura-charcoal">
                    Available Offers
                  </h2>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {coupons.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-aura-border bg-aura-cream p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-aura-burgundy px-2.5 py-1 text-xs font-bold tracking-wider text-white">
                          {c.code}
                        </span>
                        <span className="text-xs font-semibold text-aura-burgundy">
                          {c.discount_type === 'percentage'
                            ? `${c.discount_value}% OFF`
                            : `${formatPaiseToINR(c.discount_value)} OFF`}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-aura-charcoal">
                        {c.description || 'Apply this code during checkout.'}
                      </p>
                      {c.min_order_paise > 0 ? (
                        <p className="mt-1 text-xs text-aura-muted">
                          Min. order {formatPaiseToINR(c.min_order_paise)}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ) : null}

          {/* 7. Lifestyle Inspiration */}
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-10">
            <div className="grid items-center gap-8 overflow-hidden rounded-2xl border border-aura-border bg-aura-warm-white p-6 shadow-card sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-aura-burgundy">
                  Room Styling
                </p>
                <h2 className="mt-2 font-serif text-3xl font-semibold text-aura-charcoal">
                  Styled for Quiet Living
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-aura-muted">
                  Pair matte ceramic forms with warm timber, linen, and indirect morning light.
                  Browse our curated styling notes to find balanced heights and textures.
                </p>
                <Link
                  to="/inspiration"
                  className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-aura-burgundy px-6 py-2.5 text-sm font-semibold text-white hover:bg-aura-burgundy-hover"
                >
                  <span>View Inspiration</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:col-span-6">
                {featuredProducts.slice(0, 2).map((p) => (
                  <Link
                    key={p.id}
                    to={`/product/${p.slug}`}
                    className="overflow-hidden rounded-xl border border-aura-border bg-aura-cream"
                  >
                    <StorageImage
                      path={p.primary_image?.storage_path}
                      alt={p.name}
                      className="aspect-[4/5] w-full object-cover"
                    />
                  </Link>
                ))}
              </div>
            </div>
          </section>

          {/* 8. Genuine Customer Reviews (only shown when real published reviews exist) */}
          {reviews.length > 0 ? (
            <section className="border-t border-aura-border bg-aura-blush/35">
              <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-10">
                <h2 className="text-center font-serif text-3xl font-semibold text-aura-charcoal">
                  In Our Customers&rsquo; Homes
                </h2>
                <div className="mt-8 grid gap-5 md:grid-cols-3">
                  {reviews.slice(0, 3).map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-xl border border-aura-border bg-aura-warm-white p-5 shadow-card"
                    >
                      <div className="flex items-center gap-1 text-aura-gold">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="h-4 w-4 fill-current" aria-hidden="true" />
                        ))}
                      </div>
                      {rev.title ? (
                        <h3 className="mt-3 text-sm font-semibold text-aura-charcoal">
                          {rev.title}
                        </h3>
                      ) : null}
                      <p className="mt-2 text-sm leading-relaxed text-aura-muted">{rev.body}</p>
                      <div className="mt-4 flex items-center justify-between text-xs text-aura-muted">
                        <span className="font-semibold text-aura-charcoal">
                          {rev.reviewer_name}
                        </span>
                        <Link
                          to={`/product/${rev.product_slug}`}
                          className="text-aura-burgundy hover:underline"
                        >
                          {rev.product_name}
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
