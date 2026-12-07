import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Lock, MapPin, ShieldCheck, Tag } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaiseToINR } from '../../lib/formatters';
import { useAuth } from '../../context/AuthContext';
import { useStorefront } from '../../context/StorefrontContext';
import { Button } from '../../components/ui/Button';
import { StorageImage } from '../../components/ui/StorageImage';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { ErrorAlert } from '../../components/ui/StateViews';

const INITIAL_ADDRESS = {
  recipient_name: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
};

export function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { cartItems, guestToken, clearCart } = useStorefront();

  const [savedAddresses, setSavedAddresses] = useState([]);
  const [customerName, setCustomerName] = useState(profile?.full_name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || profile?.email || '');
  const [customerPhone, setCustomerPhone] = useState(profile?.phone || '');
  const [shippingAddress, setShippingAddress] = useState({
    ...INITIAL_ADDRESS,
    recipient_name: profile?.full_name || '',
    phone: profile?.phone || '',
  });

  const [couponInput, setCouponInput] = useState(location.state?.couponCode || '');
  const [appliedCoupon, setAppliedCoupon] = useState(location.state?.couponCode || '');
  const [paymentPreference, setPaymentPreference] = useState('payment_pending');

  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (profile || user) {
      setCustomerName((prev) => prev || profile?.full_name || '');
      setCustomerEmail((prev) => prev || user?.email || profile?.email || '');
      setCustomerPhone((prev) => prev || profile?.phone || '');
    }
  }, [profile, user]);

  useEffect(() => {
    if (!user) return;
    apiRequest('/customer/addresses')
      .then((res) => {
        const list = res?.addresses || [];
        setSavedAddresses(list);
        const def = list.find((a) => a.is_default) || list[0];
        if (def) {
          setShippingAddress({
            recipient_name: def.recipient_name,
            phone: def.phone,
            line1: def.line1,
            line2: def.line2 || '',
            city: def.city,
            state: def.state,
            postal_code: def.postal_code,
            country: def.country || 'India',
          });
        }
      })
      .catch(() => {});
  }, [user]);

  const refreshQuote = useCallback(async () => {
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
          coupon_code: appliedCoupon || null,
          shipping_state: shippingAddress.state || '',
        },
      });
      setQuote(res.quote);
    } catch (err) {
      setQuoteError(err?.message || 'Unable to compute checkout quote.');
      if (appliedCoupon) setAppliedCoupon('');
    } finally {
      setQuoting(false);
    }
  }, [cartItems, appliedCoupon, shippingAddress.state]);

  useEffect(() => {
    refreshQuote();
  }, [refreshQuote]);

  const handleApplyCoupon = (e) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setAppliedCoupon(code);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (
      !customerName.trim() ||
      !customerEmail.trim() ||
      !customerPhone.trim() ||
      !shippingAddress.recipient_name.trim() ||
      !shippingAddress.line1.trim() ||
      !shippingAddress.city.trim() ||
      !shippingAddress.state.trim() ||
      !shippingAddress.postal_code.trim()
    ) {
      setSubmitError('Please fill in all required contact and shipping address fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest('/checkout/place-order', {
        method: 'POST',
        body: {
          items: cartItems.map((i) => ({
            product_id: i.product_id,
            variant_id: i.variant_id || null,
            quantity: i.quantity,
          })),
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim(),
          customer_phone: customerPhone.trim(),
          shipping_address: {
            ...shippingAddress,
            phone: shippingAddress.phone.trim() || customerPhone.trim(),
          },
          coupon_code: appliedCoupon || null,
          payment_preference: paymentPreference,
          guest_token: guestToken,
        },
      });

      await clearCart();
      navigate(`/order-confirmation/${encodeURIComponent(res.order.order_number)}`, {
        state: { order: res.order },
      });
    } catch (err) {
      setSubmitError(err?.message || 'Could not place order. Please review your details.');
    } finally {
      setSubmitting(false);
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <h1 className="font-serif text-3xl font-semibold text-aura-charcoal">
          Your Bag is Empty
        </h1>
        <p className="mt-2 text-sm text-aura-muted">
          Add items to your shopping bag before proceeding to checkout.
        </p>
        <Button className="mt-6" onClick={() => navigate('/shop')}>
          Return to Shop
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-aura-border pb-5">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-aura-charcoal">Checkout</h1>
          <p className="mt-1 text-sm text-aura-muted">
            {user
              ? `Signed in as ${user.email}`
              : 'Guest checkout available — or sign in for saved addresses & order history.'}
          </p>
        </div>
        {!user ? (
          <Link to="/login" state={{ from: '/checkout' }} className="text-sm font-semibold text-aura-burgundy hover:underline">
            Sign in instead →
          </Link>
        ) : null}
      </div>

      <form onSubmit={handlePlaceOrder} className="mt-8 grid gap-8 lg:grid-cols-12" noValidate>
        <div className="space-y-6 lg:col-span-7">
          {submitError ? <ErrorAlert message={submitError} /> : null}

          {/* Contact Info */}
          <section className="rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
            <h2 className="font-serif text-xl font-semibold text-aura-charcoal">
              1. Contact Information
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormField label="Full Name" htmlFor="co-name" required>
                <input
                  id="co-name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={inputClassName}
                  required
                />
              </FormField>
              <FormField label="Phone" htmlFor="co-phone" required>
                <input
                  id="co-phone"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className={inputClassName}
                  required
                />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Email Address" htmlFor="co-email" required>
                  <input
                    id="co-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className={inputClassName}
                    required
                  />
                </FormField>
              </div>
            </div>
          </section>

          {/* Saved addresses picker */}
          {savedAddresses.length > 0 ? (
            <section className="rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-aura-charcoal">
                <MapPin className="h-4 w-4 text-aura-burgundy" aria-hidden="true" /> Saved Addresses
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() =>
                      setShippingAddress({
                        recipient_name: addr.recipient_name,
                        phone: addr.phone,
                        line1: addr.line1,
                        line2: addr.line2 || '',
                        city: addr.city,
                        state: addr.state,
                        postal_code: addr.postal_code,
                        country: addr.country || 'India',
                      })
                    }
                    className="rounded-lg border border-aura-border bg-aura-cream/60 p-3 text-left text-xs hover:border-aura-burgundy"
                  >
                    <p className="font-semibold text-aura-charcoal">
                      {addr.label || addr.recipient_name}
                    </p>
                    <p className="mt-0.5 text-aura-muted">
                      {addr.line1}, {addr.city}, {addr.state} — {addr.postal_code}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {/* Shipping Address */}
          <section className="rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
            <h2 className="font-serif text-xl font-semibold text-aura-charcoal">
              2. Shipping Address
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormField label="Recipient Name" htmlFor="ship-name" required>
                <input
                  id="ship-name"
                  value={shippingAddress.recipient_name}
                  onChange={(e) =>
                    setShippingAddress((a) => ({ ...a, recipient_name: e.target.value }))
                  }
                  className={inputClassName}
                  required
                />
              </FormField>
              <FormField label="Delivery Phone" htmlFor="ship-phone" required>
                <input
                  id="ship-phone"
                  value={shippingAddress.phone}
                  onChange={(e) => setShippingAddress((a) => ({ ...a, phone: e.target.value }))}
                  className={inputClassName}
                  required
                />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Address Line 1" htmlFor="ship-line1" required>
                  <input
                    id="ship-line1"
                    value={shippingAddress.line1}
                    onChange={(e) => setShippingAddress((a) => ({ ...a, line1: e.target.value }))}
                    className={inputClassName}
                    required
                  />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <FormField label="Address Line 2 (optional)" htmlFor="ship-line2">
                  <input
                    id="ship-line2"
                    value={shippingAddress.line2}
                    onChange={(e) => setShippingAddress((a) => ({ ...a, line2: e.target.value }))}
                    className={inputClassName}
                  />
                </FormField>
              </div>
              <FormField label="City" htmlFor="ship-city" required>
                <input
                  id="ship-city"
                  value={shippingAddress.city}
                  onChange={(e) => setShippingAddress((a) => ({ ...a, city: e.target.value }))}
                  className={inputClassName}
                  required
                />
              </FormField>
              <FormField label="State" htmlFor="ship-state" required>
                <input
                  id="ship-state"
                  value={shippingAddress.state}
                  onChange={(e) => setShippingAddress((a) => ({ ...a, state: e.target.value }))}
                  placeholder="Karnataka"
                  className={inputClassName}
                  required
                />
              </FormField>
              <FormField label="PIN Code" htmlFor="ship-pin" required>
                <input
                  id="ship-pin"
                  value={shippingAddress.postal_code}
                  onChange={(e) =>
                    setShippingAddress((a) => ({ ...a, postal_code: e.target.value }))
                  }
                  placeholder="576101"
                  className={inputClassName}
                  required
                />
              </FormField>
              <FormField label="Country" htmlFor="ship-country">
                <input
                  id="ship-country"
                  value={shippingAddress.country}
                  onChange={(e) => setShippingAddress((a) => ({ ...a, country: e.target.value }))}
                  className={inputClassName}
                />
              </FormField>
            </div>
          </section>

          {/* Payment Foundation */}
          <section className="rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
            <h2 className="font-serif text-xl font-semibold text-aura-charcoal">
              3. Payment Selection
            </h2>
            <p className="mt-1 text-xs text-aura-muted">
              Live Razorpay checkout will be activated in the Payment Gateway phase. Orders placed
              now record a verified payment foundation without charging your card.
            </p>
            <div className="mt-4 space-y-3">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-aura-border bg-aura-cream/60 p-3.5">
                <input
                  type="radio"
                  name="payment_pref"
                  value="payment_pending"
                  checked={paymentPreference === 'payment_pending'}
                  onChange={() => setPaymentPreference('payment_pending')}
                  className="mt-1 text-aura-burgundy"
                />
                <div className="text-sm">
                  <p className="font-semibold text-aura-charcoal">
                    Online Payment (Razorpay Foundation)
                  </p>
                  <p className="text-xs text-aura-muted">
                    Reserves inventory and records order with payment status &ldquo;pending&rdquo;.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-aura-border bg-aura-cream/60 p-3.5">
                <input
                  type="radio"
                  name="payment_pref"
                  value="cod_pending"
                  checked={paymentPreference === 'cod_pending'}
                  onChange={() => setPaymentPreference('cod_pending')}
                  className="mt-1 text-aura-burgundy"
                />
                <div className="text-sm">
                  <p className="font-semibold text-aura-charcoal">Cash on Delivery Request</p>
                  <p className="text-xs text-aura-muted">
                    Subject to pincode confirmation (records status &ldquo;cod_pending&rdquo;).
                  </p>
                </div>
              </label>
            </div>
          </section>
        </div>

        {/* Verified Order Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
            <h2 className="font-serif text-xl font-semibold text-aura-charcoal">Order Review</h2>

            <ul className="mt-4 divide-y divide-aura-border">
              {(quote?.items || cartItems).map((item) => (
                <li
                  key={`${item.product_id}-${item.variant_id || 'base'}`}
                  className="flex items-center gap-3 py-3"
                >
                  <StorageImage
                    path={item.image_path}
                    alt={item.product_name}
                    className="h-14 w-12 shrink-0 rounded-md object-cover"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="truncate font-medium text-aura-charcoal">{item.product_name}</p>
                    {item.variant_title ? (
                      <p className="text-aura-muted">{item.variant_title}</p>
                    ) : null}
                    <p className="text-aura-muted">Qty: {item.quantity}</p>
                  </div>
                  <p className="text-xs font-semibold text-aura-charcoal tabular-nums">
                    {formatPaiseToINR(
                      item.line_subtotal_paise ??
                        Number(item.selling_price_paise) * Number(item.quantity)
                    )}
                  </p>
                </li>
              ))}
            </ul>

            {/* Coupon */}
            <div className="mt-4 flex gap-2 border-t border-aura-border pt-4">
              <label htmlFor="co-coupon" className="sr-only">
                Coupon code
              </label>
              <input
                id="co-coupon"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Apply coupon code"
                className={inputClassName}
              />
              <Button type="button" variant="secondary" size="sm" onClick={handleApplyCoupon} loading={quoting}>
                Apply
              </Button>
            </div>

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

            <dl className="mt-5 space-y-2 border-t border-aura-border pt-4 text-sm tabular-nums">
              <div className="flex justify-between">
                <dt className="text-aura-muted">Subtotal</dt>
                <dd>{formatPaiseToINR(quote?.subtotal_paise)}</dd>
              </div>
              {quote?.discount_paise > 0 ? (
                <div className="flex justify-between text-aura-success">
                  <dt>Discount ({quote.coupon_code})</dt>
                  <dd>-{formatPaiseToINR(quote.discount_paise)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-aura-muted">Shipping</dt>
                <dd>
                  {quote?.shipping_configured
                    ? quote.shipping_paise === 0
                      ? 'Free'
                      : formatPaiseToINR(quote.shipping_paise)
                    : 'Pending config (₹0.00)'}
                </dd>
              </div>

              {quote?.tax_registered ? (
                <>
                  {quote.is_intrastate ? (
                    <>
                      <div className="flex justify-between text-xs text-aura-muted">
                        <dt>CGST</dt>
                        <dd>{formatPaiseToINR(quote.cgst_paise)}</dd>
                      </div>
                      <div className="flex justify-between text-xs text-aura-muted">
                        <dt>SGST</dt>
                        <dd>{formatPaiseToINR(quote.sgst_paise)}</dd>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-xs text-aura-muted">
                      <dt>IGST</dt>
                      <dd>{formatPaiseToINR(quote.igst_paise)}</dd>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex justify-between text-xs text-aura-muted">
                  <dt>GST</dt>
                  <dd>Pending GST registration (₹0.00)</dd>
                </div>
              )}

              <div className="flex justify-between border-t border-aura-border pt-3 text-base font-bold text-aura-charcoal">
                <dt>Total Payable</dt>
                <dd>{formatPaiseToINR(quote?.grand_total_paise)}</dd>
              </div>
            </dl>

            <Button type="submit" loading={submitting} disabled={quoting} className="mt-6 w-full">
              <Lock className="inline h-4 w-4" aria-hidden="true" /> Place Order
            </Button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-aura-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-aura-burgundy" aria-hidden="true" />
              Totals, discounts, and stock are verified on the server.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}

export function OrderConfirmationPage() {
  const { orderNumber } = useParams();
  const location = useLocation();
  const order = location.state?.order || null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
      <div className="rounded-2xl border border-aura-border bg-aura-warm-white p-8 shadow-card sm:p-10">
        <CheckCircle2 className="mx-auto h-14 w-14 text-aura-success" aria-hidden="true" />
        <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-aura-burgundy">
          Order Confirmed
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-aura-charcoal">
          Thank you for shopping with AURA
        </h1>
        <p className="mt-2 text-sm text-aura-muted">
          Your order reference number is{' '}
          <strong className="font-mono text-aura-charcoal">{orderNumber}</strong>.
        </p>

        {order ? (
          <div className="mt-6 rounded-xl border border-aura-border bg-aura-cream/60 p-4 text-left text-sm tabular-nums">
            <div className="flex justify-between py-1">
              <span className="text-aura-muted">Order Status</span>
              <span className="font-semibold capitalize">{order.order_status}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-aura-muted">Payment Status</span>
              <span className="font-semibold">{order.payment_status}</span>
            </div>
            <div className="flex justify-between border-t border-aura-border pt-2 font-bold">
              <span>Grand Total</span>
              <span>{formatPaiseToINR(order.grand_total_paise)}</span>
            </div>
          </div>
        ) : null}

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            to="/track-order"
            className="inline-flex min-h-[42px] items-center rounded-full bg-aura-burgundy px-6 py-2 text-sm font-semibold text-white hover:bg-aura-burgundy-hover"
          >
            Track Order
          </Link>
          <Link
            to="/shop"
            className="inline-flex min-h-[42px] items-center rounded-full border border-aura-border bg-aura-cream px-6 py-2 text-sm font-semibold text-aura-charcoal hover:border-aura-burgundy"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
