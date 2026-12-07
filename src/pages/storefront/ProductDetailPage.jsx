import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Heart, Minus, Plus, ShieldCheck, ShoppingBag, Star, Tag, Truck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  computeDiscountPercent,
  formatBpsToPercent,
  formatDateOnly,
  formatPaiseToINR,
} from '../../lib/formatters';
import { useAuth } from '../../context/AuthContext';
import { useStorefront } from '../../context/StorefrontContext';
import { StorageImage } from '../../components/ui/StorageImage';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ProductCard } from '../../components/storefront/ProductCard';
import { FormField, inputClassName, textareaClassName } from '../../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateViews';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToCart, isWishlisted, toggleWishlist } = useStorefront();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedOptions, setSelectedOptions] = useState({});
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  // Review state
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', body: '' });
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/storefront/products/${encodeURIComponent(slug)}`);
      setDetail(res);
      setActiveImageIndex(0);
      setQuantity(1);

      const firstVariant = res.product?.variants?.[0];
      if (firstVariant?.options) {
        const initOpts = {};
        for (const opt of firstVariant.options) {
          initOpts[opt.option_type_code] = opt.value;
        }
        setSelectedOptions(initOpts);
      } else {
        setSelectedOptions({});
      }
    } catch (err) {
      setError(err?.message || 'Unable to load product details.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  const product = detail?.product || null;
  const variants = useMemo(() => product?.variants || [], [product]);

  // Group available option types & values across active variants
  const optionGroups = useMemo(() => {
    const groups = new Map();
    for (const v of variants) {
      for (const opt of v.options || []) {
        if (!groups.has(opt.option_type_code)) {
          groups.set(opt.option_type_code, {
            code: opt.option_type_code,
            name: opt.option_type_name,
            values: [],
          });
        }
        const entry = groups.get(opt.option_type_code);
        if (!entry.values.includes(opt.value)) {
          entry.values.push(opt.value);
        }
      }
    }
    return Array.from(groups.values());
  }, [variants]);

  const selectedVariant = useMemo(() => {
    if (!product?.has_variants || variants.length === 0) return null;
    const match = variants.find((v) =>
      (v.options || []).every((opt) => selectedOptions[opt.option_type_code] === opt.value)
    );
    return match || variants[0];
  }, [product, variants, selectedOptions]);

  // Switch displayed gallery to variant-specific images first when a variant has dedicated images
  const galleryImages = useMemo(() => {
    const all = product?.images || [];
    if (!selectedVariant) return all;
    const specific = all.filter((img) => img.variant_id === selectedVariant.id);
    const general = all.filter((img) => !img.variant_id);
    if (specific.length > 0) return [...specific, ...general];
    return all;
  }, [product, selectedVariant]);

  useEffect(() => {
    setActiveImageIndex(0);
  }, [selectedVariant?.id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
        <LoadingState message="Loading piece details..." />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-10">
        <ErrorAlert message={error || 'Product not found.'} onRetry={loadProduct} />
        <Link to="/shop" className="mt-4 inline-block text-sm font-semibold text-aura-burgundy hover:underline">
          ← Back to Shop
        </Link>
      </div>
    );
  }

  const sellingPaise = selectedVariant?.selling_price_paise ?? product.selling_price_paise;
  const mrpPaise = selectedVariant?.mrp_paise ?? product.mrp_paise;
  const discountPercent = computeDiscountPercent(mrpPaise, sellingPaise);
  const availableQty = selectedVariant?.available_qty ?? product.stock?.available_qty ?? 0;
  const lowThreshold = selectedVariant?.low_stock_threshold ?? product.stock?.low_stock_threshold ?? 5;
  const inStock = availableQty > 0;
  const wishlisted = isWishlisted(product.id);
  const activeImage = galleryImages[activeImageIndex] || galleryImages[0] || null;
  const taxInfo = detail?.tax_info;
  const reviews = detail?.reviews || [];
  const coupons = detail?.available_coupons || [];
  const related = detail?.related_products || [];

  const handleOptionSelect = (typeCode, val) => {
    setSelectedOptions((prev) => ({ ...prev, [typeCode]: val }));
  };

  const handleAddToBag = async () => {
    if (!inStock) return;
    setAdding(true);
    try {
      await addToCart({
        product,
        variant: selectedVariant,
        quantity: Math.min(quantity, availableQty),
        openDrawer: true,
      });
    } finally {
      setAdding(false);
    }
  };

  const handleWishlistToggle = async () => {
    const res = await toggleWishlist(product, selectedVariant?.id || null);
    if (res?.requiresAuth) {
      navigate('/login', { state: { from: `/product/${product.slug}` } });
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess('');
    setSubmittingReview(true);
    try {
      await apiRequest(`/storefront/products/${encodeURIComponent(product.slug)}/reviews`, {
        method: 'POST',
        body: reviewForm,
      });
      setReviewSuccess('Thank you! Your review has been published.');
      setReviewForm({ rating: 5, title: '', body: '' });
      await loadProduct();
    } catch (err) {
      setReviewError(err?.message || 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-aura-muted">
        <Link to="/" className="hover:text-aura-burgundy hover:underline">
          Home
        </Link>
        <span>/</span>
        <Link to="/shop" className="hover:text-aura-burgundy hover:underline">
          Shop
        </Link>
        {product.category ? (
          <>
            <span>/</span>
            <Link to={`/category/${product.category.slug}`} className="hover:text-aura-burgundy hover:underline">
              {product.category.name}
            </Link>
          </>
        ) : null}
        <span>/</span>
        <span className="font-medium text-aura-charcoal">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Image Gallery */}
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-aura-border bg-aura-warm-white shadow-card">
            <StorageImage
              path={activeImage?.storage_path}
              alt={activeImage?.alt_text || product.name}
              className="aspect-[4/5] w-full object-cover"
            />
          </div>

          {galleryImages.length > 1 ? (
            <div className="mt-4 grid grid-cols-5 gap-3">
              {galleryImages.map((img, idx) => (
                <button
                  key={img.id || idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`overflow-hidden rounded-lg border-2 transition-colors ${
                    idx === activeImageIndex
                      ? 'border-aura-burgundy'
                      : 'border-aura-border hover:border-aura-taupe'
                  }`}
                >
                  <StorageImage
                    path={img.storage_path}
                    alt={img.alt_text || `${product.name} ${idx + 1}`}
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Product Info & Purchase Actions */}
        <div className="lg:col-span-5">
          {product.category?.name ? (
            <p className="text-xs font-semibold uppercase tracking-widest text-aura-burgundy">
              {product.category.name}
            </p>
          ) : null}
          <h1 className="mt-2 font-serif text-3xl font-semibold text-aura-charcoal sm:text-4xl">
            {product.name}
          </h1>

          {/* Rating summary (only when real reviews exist) */}
          {Number(product.rating_summary?.review_count || 0) > 0 ? (
            <div className="mt-2 flex items-center gap-2 text-sm text-aura-charcoal">
              <div className="flex items-center gap-0.5 text-aura-gold">
                <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                <span className="font-semibold">{product.rating_summary.average_rating}</span>
              </div>
              <a href="#product-reviews" className="text-xs text-aura-muted hover:underline">
                ({product.rating_summary.review_count} review
                {Number(product.rating_summary.review_count) === 1 ? '' : 's'})
              </a>
            </div>
          ) : null}

          {/* Pricing & GST */}
          <div className="mt-5 rounded-xl border border-aura-border bg-aura-warm-white p-4">
            <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-bold text-aura-charcoal">
                {formatPaiseToINR(sellingPaise)}
              </span>
              {mrpPaise > sellingPaise ? (
                <>
                  <span className="text-sm text-aura-muted line-through">
                    MRP {formatPaiseToINR(mrpPaise)}
                  </span>
                  <Badge variant="primary">Save {discountPercent}%</Badge>
                </>
              ) : null}
            </div>
            <p className="mt-1.5 text-xs text-aura-muted">
              {taxInfo?.registration_status === 'registered' && taxInfo?.applicable_rate
                ? `Applicable GST (${taxInfo.applicable_rate.category_name}): CGST ${formatBpsToPercent(
                    taxInfo.applicable_rate.cgst_bps
                  )} + SGST ${formatBpsToPercent(taxInfo.applicable_rate.sgst_bps)} / IGST ${formatBpsToPercent(
                    taxInfo.applicable_rate.igst_bps
                  )} calculated at checkout.`
                : 'Tax calculation: GST configuration pending; exact breakdown shown at checkout.'}
            </p>
          </div>

          {product.short_description ? (
            <p className="mt-4 text-sm leading-relaxed text-aura-muted">
              {product.short_description}
            </p>
          ) : null}

          {/* Variant Selectors */}
          {optionGroups.length > 0 ? (
            <div className="mt-6 space-y-4">
              {optionGroups.map((group) => (
                <div key={group.code}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-aura-charcoal">
                    {group.name}: <span className="text-aura-burgundy">{selectedOptions[group.code]}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {group.values.map((val) => {
                      const active = selectedOptions[group.code] === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleOptionSelect(group.code, val)}
                          className={`min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-aura-burgundy bg-aura-burgundy text-white'
                              : 'border-aura-border bg-aura-warm-white text-aura-charcoal hover:border-aura-burgundy'
                          }`}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Stock Status & SKU */}
          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs">
            <Badge variant={inStock ? (availableQty <= lowThreshold ? 'warning' : 'success') : 'danger'}>
              {!inStock
                ? 'Out of stock'
                : availableQty <= lowThreshold
                ? `Only ${availableQty} left`
                : `In stock (${availableQty} available)`}
            </Badge>
            <span className="text-aura-muted">
              SKU: {selectedVariant?.sku || product.sku}
            </span>
            <Badge variant="neutral">{product.product_type}</Badge>
          </div>

          {/* Quantity & CTA */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-full border border-aura-border bg-aura-warm-white">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={quantity <= 1 || !inStock}
                onClick={() => setQuantity((q) => Math.max(q - 1, 1))}
                className="flex h-11 w-11 items-center justify-center text-aura-charcoal disabled:opacity-40"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="min-w-[2rem] text-center text-sm font-semibold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={!inStock || quantity >= availableQty}
                onClick={() => setQuantity((q) => Math.min(q + 1, availableQty))}
                className="flex h-11 w-11 items-center justify-center text-aura-charcoal disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <Button
              disabled={!inStock}
              loading={adding}
              onClick={handleAddToBag}
              className="flex-1"
            >
              <ShoppingBag className="inline h-4 w-4" aria-hidden="true" />{' '}
              {inStock ? 'Add to Bag' : 'Currently Unavailable'}
            </Button>

            <button
              type="button"
              onClick={handleWishlistToggle}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                wishlisted
                  ? 'border-aura-burgundy bg-aura-burgundy text-white'
                  : 'border-aura-border bg-aura-warm-white text-aura-charcoal hover:border-aura-burgundy'
              }`}
            >
              <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} aria-hidden="true" />
            </button>
          </div>

          {/* Available Coupons */}
          {coupons.length > 0 ? (
            <div className="mt-6 rounded-xl border border-aura-border bg-aura-blush/35 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-aura-burgundy">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" /> Available Offers
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-aura-charcoal">
                {coupons.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    Use <strong className="font-mono">{c.code}</strong> —{' '}
                    {c.discount_type === 'percentage'
                      ? `${c.discount_value}% off`
                      : `${formatPaiseToINR(c.discount_value)} off`}
                    {c.min_order_paise > 0 ? ` (Min. ${formatPaiseToINR(c.min_order_paise)})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Specifications & Dimensions */}
          {(product.attributes || []).length > 0 ? (
            <div className="mt-6 rounded-xl border border-aura-border bg-aura-warm-white p-5">
              <h2 className="font-serif text-lg font-semibold text-aura-charcoal">
                Material & Dimensions
              </h2>
              <dl className="mt-3 divide-y divide-aura-border text-sm">
                {product.attributes.map((attr) => (
                  <div key={attr.id} className="flex justify-between gap-4 py-2">
                    <dt className="font-medium text-aura-muted">{attr.attr_key}</dt>
                    <dd className="text-right font-medium text-aura-charcoal">{attr.attr_value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}

          {product.description ? (
            <div className="mt-6">
              <h2 className="font-serif text-lg font-semibold text-aura-charcoal">Description</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-aura-muted">
                {product.description}
              </p>
            </div>
          ) : null}

          {/* Shipping & Policy Notes */}
          <div className="mt-6 space-y-2 rounded-xl border border-aura-border bg-aura-cream/60 p-4 text-xs text-aura-muted">
            <p className="flex items-center gap-2 text-aura-charcoal">
              <Truck className="h-4 w-4 text-aura-burgundy" aria-hidden="true" />
              <span>
                {detail?.shipping?.is_active && detail?.shipping?.fixed_fee_paise !== null
                  ? `Standard shipping ${formatPaiseToINR(detail.shipping.fixed_fee_paise)}${
                      detail.shipping.free_shipping_threshold_paise
                        ? ` (free over ${formatPaiseToINR(detail.shipping.free_shipping_threshold_paise)})`
                        : ''
                    }`
                  : 'Shipping details confirmed in our Shipping Policy.'}
              </span>
            </p>
            <p className="flex items-center gap-2 text-aura-charcoal">
              <ShieldCheck className="h-4 w-4 text-aura-burgundy" aria-hidden="true" />
              <span>
                {detail?.store?.return_policy_note || 'See our Returns Policy for full details.'}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section id="product-reviews" className="mt-16 border-t border-aura-border pt-12">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-serif text-2xl font-semibold text-aura-charcoal">
              Customer Reviews
            </h2>
            <p className="mt-1 text-sm text-aura-muted">
              Verified buyer feedback helps other collectors style with confidence.
            </p>

            {user ? (
              <form
                onSubmit={handleSubmitReview}
                className="mt-6 space-y-4 rounded-xl border border-aura-border bg-aura-warm-white p-5 shadow-card"
              >
                <h3 className="text-sm font-semibold text-aura-charcoal">Write a Review</h3>
                {reviewError ? <ErrorAlert message={reviewError} /> : null}
                {reviewSuccess ? <SuccessBanner message={reviewSuccess} /> : null}

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-aura-charcoal">
                    Rating
                  </span>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewForm((f) => ({ ...f, rating: star }))}
                        aria-label={`Rate ${star} out of 5`}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                          star <= reviewForm.rating
                            ? 'border-aura-gold bg-aura-gold-soft text-aura-gold'
                            : 'border-aura-border text-aura-muted'
                        }`}
                      >
                        <Star
                          className={`h-4 w-4 ${star <= reviewForm.rating ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <FormField label="Headline (optional)" htmlFor="review-title">
                  <input
                    id="review-title"
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Lovely matte glaze"
                    className={inputClassName}
                  />
                </FormField>

                <FormField label="Your Review" htmlFor="review-body" required>
                  <textarea
                    id="review-body"
                    rows={3}
                    value={reviewForm.body}
                    onChange={(e) => setReviewForm((f) => ({ ...f, body: e.target.value }))}
                    placeholder="Share how this piece fits into your space..."
                    className={textareaClassName}
                    required
                  />
                </FormField>

                <Button type="submit" loading={submittingReview}>
                  Submit Review
                </Button>
              </form>
            ) : (
              <div className="mt-6 rounded-xl border border-aura-border bg-aura-warm-white p-5">
                <p className="text-sm text-aura-muted">
                  Sign in to leave a review for this piece.
                </p>
                <Link
                  to="/login"
                  className="mt-3 inline-flex text-sm font-semibold text-aura-burgundy hover:underline"
                >
                  Sign In to Review →
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            {reviews.length === 0 ? (
              <div className="rounded-xl border border-dashed border-aura-border bg-aura-warm-white p-8 text-center">
                <p className="font-serif text-lg text-aura-charcoal">No reviews yet</p>
                <p className="mt-1 text-sm text-aura-muted">
                  Be the first to share your thoughts on {product.name}.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-xl border border-aura-border bg-aura-warm-white p-5 shadow-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 text-aura-gold">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="h-4 w-4 fill-current" aria-hidden="true" />
                        ))}
                      </div>
                      <span className="text-xs text-aura-muted">{formatDateOnly(rev.created_at)}</span>
                    </div>
                    {rev.title ? (
                      <h3 className="mt-2 text-sm font-semibold text-aura-charcoal">{rev.title}</h3>
                    ) : null}
                    <p className="mt-1.5 text-sm leading-relaxed text-aura-muted">{rev.body}</p>
                    <div className="mt-3 flex items-center gap-3 text-xs">
                      <span className="font-semibold text-aura-charcoal">{rev.reviewer_name}</span>
                      {rev.is_verified_purchase ? (
                        <span className="inline-flex items-center gap-1 text-aura-success">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" /> Verified Buyer
                        </span>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 ? (
        <section className="mt-16 border-t border-aura-border pt-12">
          <h2 className="font-serif text-2xl font-semibold text-aura-charcoal">
            Complete the Look
          </h2>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
