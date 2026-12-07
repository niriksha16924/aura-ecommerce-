import { useState } from 'react';
import { PackageSearch, Truck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDateTime, formatPaiseToINR } from '../../lib/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { ErrorAlert } from '../../components/ui/StateViews';

export function OrderTrackingPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [contact, setContact] = useState('');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleTrack = async (e) => {
    e.preventDefault();
    setError('');
    setOrder(null);
    if (!orderNumber.trim() || !contact.trim()) {
      setError('Enter both your order number and the email or phone used at checkout.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest('/storefront/orders/track', {
        method: 'POST',
        body: { order_number: orderNumber.trim(), contact: contact.trim() },
      });
      setOrder(res.order);
    } catch (err) {
      setError(err?.message || 'Order not found.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center">
        <PackageSearch className="mx-auto h-10 w-10 text-aura-burgundy" aria-hidden="true" />
        <h1 className="mt-3 font-serif text-3xl font-semibold text-aura-charcoal">
          Track Your Order
        </h1>
        <p className="mt-1 text-sm text-aura-muted">
          Enter your AURA order number along with your checkout email address or phone number.
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="mt-8 grid gap-4 rounded-2xl border border-aura-border bg-aura-warm-white p-6 shadow-card sm:grid-cols-3 sm:items-end"
      >
        <FormField label="Order Number" htmlFor="track-order-num" required>
          <input
            id="track-order-num"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="AUR-20261204-XXXXXX"
            className={inputClassName}
            required
          />
        </FormField>
        <FormField label="Email or Phone" htmlFor="track-contact" required>
          <input
            id="track-contact"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="you@example.com"
            className={inputClassName}
            required
          />
        </FormField>
        <Button type="submit" loading={loading}>
          Track Status
        </Button>
      </form>

      {error ? (
        <div className="mt-6">
          <ErrorAlert message={error} />
        </div>
      ) : null}

      {order ? (
        <div className="mt-8 space-y-6 rounded-2xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-aura-border pb-4">
            <div>
              <p className="font-mono text-lg font-bold text-aura-charcoal">{order.order_number}</p>
              <p className="text-xs text-aura-muted">Placed {formatDateTime(order.placed_at)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="primary">{order.order_status}</Badge>
              <Badge variant="neutral">{order.payment_status}</Badge>
              <Badge variant="neutral">{order.fulfillment_status}</Badge>
            </div>
          </div>

          {/* Timeline */}
          <div>
            <h2 className="font-serif text-lg font-semibold text-aura-charcoal">Status History</h2>
            <ol className="mt-3 space-y-2.5 border-l-2 border-aura-sand pl-4 text-sm">
              {(order.status_history || []).map((h) => (
                <li key={h.id}>
                  <p className="font-semibold capitalize text-aura-charcoal">{h.to_status}</p>
                  {h.note ? <p className="text-xs text-aura-muted">{h.note}</p> : null}
                  <p className="text-[11px] text-aura-taupe">{formatDateTime(h.created_at)}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Shipments */}
          {(order.shipments || []).length > 0 ? (
            <div>
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-aura-charcoal">
                <Truck className="h-4 w-4 text-aura-burgundy" aria-hidden="true" /> Shipment Updates
              </h2>
              <div className="mt-2 space-y-2 text-xs">
                {order.shipments.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap justify-between gap-2 rounded-lg border border-aura-border bg-aura-cream/60 p-3"
                  >
                    <span>
                      {s.courier_provider || 'Courier'} — Tracking:{' '}
                      <strong>{s.tracking_number || 'Pending'}</strong>
                    </span>
                    <Badge variant="neutral">{s.status}</Badge>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Items & Total */}
          <div>
            <h2 className="font-serif text-lg font-semibold text-aura-charcoal">Items</h2>
            <ul className="mt-2 divide-y divide-aura-border text-sm">
              {(order.items || []).map((item) => (
                <li key={item.id} className="flex justify-between py-2">
                  <span>
                    {item.product_name_snapshot} × {item.quantity}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatPaiseToINR(item.line_total_paise)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-aura-border pt-3 font-bold tabular-nums">
              <span>Grand Total</span>
              <span>{formatPaiseToINR(order.grand_total_paise)}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
