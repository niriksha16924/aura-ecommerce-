import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, ShoppingBag } from 'lucide-react';
import { StorageImage } from '../ui/StorageImage';
import { computeDiscountPercent, formatPaiseToINR } from '../../lib/formatters';
import { useStorefront } from '../../context/StorefrontContext';

export function ProductCard({ product }) {
  const navigate = useNavigate();
  const { addToCart, isWishlisted, toggleWishlist } = useStorefront();
  const [busy, setBusy] = useState(false);

  const price = product.effective_price_paise ?? product.selling_price_paise;
  const mrp = product.effective_mrp_paise ?? product.mrp_paise;
  const discountPercent =
    product.discount_percent ?? computeDiscountPercent(mrp, price);
  const inStock = product.in_stock ?? (product.available_qty > 0);
  const wishlisted = isWishlisted(product.id);
  const imagePath = product.primary_image?.storage_path || product.images?.[0]?.storage_path || '';

  const handleWishlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await toggleWishlist(product);
    if (res?.requiresAuth) {
      navigate('/login', { state: { from: `/product/${product.slug}` } });
    }
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!inStock) return;
    if (product.has_variants) {
      navigate(`/product/${product.slug}`);
      return;
    }
    setBusy(true);
    try {
      await addToCart({ product, quantity: 1, openDrawer: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-aura-border bg-aura-warm-white shadow-card transition-shadow hover:shadow-md">
      <Link to={`/product/${product.slug}`} className="relative block aspect-[4/5] overflow-hidden bg-aura-cream">
        <StorageImage
          path={imagePath}
          alt={product.primary_image?.alt_text || product.name}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />

        {discountPercent > 0 ? (
          <span className="absolute left-3 top-3 rounded-full bg-aura-burgundy px-2.5 py-1 text-[11px] font-semibold text-white">
            -{discountPercent}%
          </span>
        ) : !inStock ? (
          <span className="absolute left-3 top-3 rounded-full bg-aura-charcoal/85 px-2.5 py-1 text-[11px] font-semibold text-white">
            Out of stock
          </span>
        ) : null}

        <button
          type="button"
          onClick={handleWishlist}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={wishlisted}
          className={`absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
            wishlisted
              ? 'border-aura-burgundy bg-aura-burgundy text-white'
              : 'border-aura-border bg-aura-warm-white/95 text-aura-charcoal hover:border-aura-burgundy hover:text-aura-burgundy'
          }`}
        >
          <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} aria-hidden="true" />
        </button>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          {product.category?.name ? (
            <p className="text-[11px] font-medium uppercase tracking-wider text-aura-muted">
              {product.category.name}
            </p>
          ) : null}
          <Link
            to={`/product/${product.slug}`}
            className="mt-1 line-clamp-2 block min-h-[2.6rem] text-sm font-medium leading-snug text-aura-charcoal hover:text-aura-burgundy"
          >
            {product.name}
          </Link>
        </div>

        <div className="mt-3">
          <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-base font-semibold text-aura-charcoal">
              {formatPaiseToINR(price)}
            </span>
            {mrp > price ? (
              <span className="text-xs text-aura-muted line-through">
                {formatPaiseToINR(mrp)}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={!inStock || busy}
            onClick={handleQuickAdd}
            className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full border border-aura-border bg-aura-cream px-3 py-2 text-xs font-semibold text-aura-charcoal transition-colors hover:border-aura-burgundy hover:bg-aura-burgundy hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {!inStock
                ? 'Out of stock'
                : product.has_variants
                ? 'Select options'
                : busy
                ? 'Adding...'
                : 'Add to bag'}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
