import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaiseToINR } from '../../lib/formatters';
import { useStorefront } from '../../context/StorefrontContext';
import { StorageImage } from '../../components/ui/StorageImage';
import { Button } from '../../components/ui/Button';
import { inputClassName } from '../../components/ui/FormField';
import { ErrorAlert } from '../../components/ui/StateViews';

export function CartPage() {
  const navigate = useNavigate();
  const { cartItems, cartSubtotalPaise, updateCartQuantity, removeFromCart } = useStorefront();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoting, setQuoting] = useState(false);

  const fetchQuote = useCallback(
    async (couponCode = appliedCoupon) => {
      if (cartItems.length === 0) {
        setQuote(null);
        return;
      }
      setQuoting(true);
      setQuoteError('');
      try {
        const res = await apiRequest('/checkout/quote', {
          method: 'POST',
          body: {
            items: cartItems.map((i) => ({
              product_id: i.product_id,
              variant_id: i.variant_id || null,
              quantity: i.quantity,
            })),
            coupon_code: couponCode || null,
          },
        });
        setQuote(res.quote);
      } catch (err) {
        setQuoteError(err?.message || 'Could not refresh cart quote.');
        if (couponCode) {
          setAppliedCoupon('');
        }
      } finally {
        setQuoting(false);
      }
    },
    [cartItems, appliedCoupon]
  );

  useEffect(() => {
    fetchQuote(appliedCoupon);
  }, [fetchQuote, appliedCoupon]);

  const handleApplyCoupon = (e) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setAppliedCoupon(code);
  };

  if (cartItems.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <ShoppingBag className="mx-auto h-12 w-12 text-aura-taupe" aria-hidden="true" />
        <h1 className="mt-4 font-serif text-3xl font-semibold text-aura-charcoal">
          Your Shopping Bag is Empty
        </h1>
        <p className="mt-2 text-sm text-aura-muted">
          Discover handcrafted vases and home décor accents to style your living space.
        </p>
        <Button className="mt-6" onClick={() => navigate('/shop')}>
          Explore Collection
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
      <h1 className="font-serif text-3xl font-semibold text-aura-charcoal">Shopping Bag</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {cartItems.map((item) => (
            <div
              key={`${item.product_id}-${item.variant_id || 'base'}`}
              className="flex gap-4 rounded-xl border border-aura-border bg-aura-warm-white p-4 shadow-card"
            >
              <StorageImage
                path={item.image_path}
                alt={item.product_name}
                className="h-28 w-24 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      to={`/product/${item.product_slug}`}
                      className="font-medium text-aura-charcoal hover:text-aura-burgundy hover:underline"
                    >
                      {item.product_name}
                    </Link>
                    {item.variant_title ? (
                      <p className="text-xs text-aura-muted">{item.variant_title}</p>
                    ) : null}
                    <p className="text-xs text-aura-muted">SKU: {item.sku}</p>
                  </div>
                  <p className="text-base font-semibold text-aura-charcoal tabular-nums">
                    {formatPaiseToINR(Number(item.selling_price_paise) * Number(item.quantity))}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <div className="inline-flex items-center rounded-full border border-aura-border bg-aura-cream">
                    <button
                      type="button"
                      aria-label={`Decrease quantity for ${item.product_name}`}
                      disabled={item.quantity <= 1}
                      onClick={() =>
                        updateCartQuantity(item.product_id, item.variant_id, item.quantity - 1)
                      }
                      className="flex h-9 w-9 items-center justify-center disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="px-3 text-xs font-semibold tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Increase quantity for ${item.product_name}`}
                      onClick={() =>
                        updateCartQuantity(item.product_id, item.variant_id, item.quantity + 1)
                      }
                      className="flex h-9 w-9 items-center justify-center"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeFromCart(item.product_id, item.variant_id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-aura-muted hover:text-aura-error"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Summary & Coupon */}
        <div className="lg:col-span-4">
          <div className="rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
            <h2 className="font-serif text-xl font-semibold text-aura-charcoal">Order Summary</h2>

            <form onSubmit={handleApplyCoupon} className="mt-4 flex gap-2">
              <label htmlFor="cart-coupon-input" className="sr-only">
                Coupon code
              </label>
              <input
                id="cart-coupon-input"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon code"
                className={inputClassName}
              />
              <Button type="submit" variant="secondary" size="sm" loading={quoting}>
                Apply
              </Button>
            </form>

            {appliedCoupon ? (
              <div className="mt-2 flex items-center justify-between rounded-lg bg-aura-cream px-3 py-1.5 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-aura-burgundy">
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" /> {appliedCoupon}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon('');
                    setCouponInput('');
                  }}
                  className="text-aura-muted hover:underline"
                >
                  Remove
                </button>
              </div>
            ) : null}

            {quoteError ? (
              <div className="mt-3">
                <ErrorAlert message={quoteError} />
              </div>
            ) : null}

            <dl className="mt-5 space-y-2.5 border-t border-aura-border pt-4 text-sm tabular-nums">
              <div className="flex justify-between">
                <dt className="text-aura-muted">Subtotal</dt>
                <dd className="font-medium text-aura-charcoal">
                  {formatPaiseToINR(quote?.subtotal_paise ?? cartSubtotalPaise)}
                </dd>
              </div>
              {quote?.discount_paise > 0 ? (
                <div className="flex justify-between text-aura-success">
                  <dt>Coupon Discount</dt>
                  <dd>-{formatPaiseToINR(quote.discount_paise)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-aura-muted">Shipping</dt>
                <dd className="text-aura-charcoal">
                  {quote?.shipping_configured
                    ? quote.shipping_paise === 0
                      ? 'Free'
                      : formatPaiseToINR(quote.shipping_paise)
                    : 'Pending config'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-aura-muted">GST</dt>
                <dd className="text-aura-charcoal">
                  {quote?.tax_registered
                    ? formatPaiseToINR(quote.tax_paise)
                    : 'Pending GST setup'}
                </dd>
              </div>
              <div className="flex justify-between border-t border-aura-border pt-3 text-base font-bold">
                <dt>Estimated Total</dt>
                <dd>{formatPaiseToINR(quote?.grand_total_paise ?? cartSubtotalPaise)}</dd>
              </div>
            </dl>

            <Button
              className="mt-6 w-full"
              onClick={() =>
                navigate('/checkout', { state: { couponCode: appliedCoupon || '' } })
              }
            >
              Proceed to Checkout
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
