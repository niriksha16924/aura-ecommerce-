import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaiseToINR } from '../../lib/formatters';
import { useStorefront } from '../../context/StorefrontContext';
import { Button } from '../../components/ui/Button';
import { FormField, inputClassName, textareaClassName } from '../../components/ui/FormField';
import { ErrorAlert, SuccessBanner } from '../../components/ui/StateViews';

const POLICY_META = {
  shipping: { title: 'Shipping Policy', field: 'shipping_policy_note' },
  returns: { title: 'Returns & Refunds Policy', field: 'return_policy_note' },
  privacy: { title: 'Privacy Policy', field: 'privacy_policy_note' },
  terms: { title: 'Terms of Service', field: 'terms_note' },
};

export function PolicyPage() {
  const { type } = useParams();
  const { store, shipping } = useStorefront();
  const meta = POLICY_META[type] || POLICY_META.shipping;
  const note = store?.[meta.field];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold text-aura-charcoal">{meta.title}</h1>
      <div className="mt-6 rounded-2xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
        <p className="whitespace-pre-line text-sm leading-relaxed text-aura-charcoal">
          {note ||
            `${meta.title} copy has not been published yet in Store Settings. Please reach out to AURA Customer Support for assistance.`}
        </p>

        {type === 'shipping' ? (
          <div className="mt-6 border-t border-aura-border pt-4 text-xs text-aura-muted">
            <p className="font-semibold text-aura-charcoal">Current Shipping Configuration</p>
            <p className="mt-1">
              {shipping?.is_active && shipping?.fixed_fee_paise !== null
                ? `Fixed shipping fee: ${formatPaiseToINR(shipping.fixed_fee_paise)}${
                    shipping.free_shipping_threshold_paise
                      ? ` · Free shipping above ${formatPaiseToINR(
                          shipping.free_shipping_threshold_paise
                        )}`
                      : ''
                  }`
                : 'Courier provider and fixed shipping charge are pending final owner configuration.'}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ContactPage() {
  const { store } = useStorefront();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    order_number: '',
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await apiRequest('/storefront/support', { method: 'POST', body: form });
      setSuccess('Your message has been received by AURA Customer Support.');
      setForm({ name: '', email: '', phone: '', order_number: '', subject: '', message: '' });
    } catch (err) {
      setError(err?.message || 'Unable to submit your request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-10">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h1 className="font-serif text-3xl font-semibold text-aura-charcoal">
            Contact AURA Support
          </h1>
          <p className="mt-2 text-sm text-aura-muted">
            Questions about dimensions, ceramic care, or an order? Send us a note and our team
            will respond.
          </p>

          <div className="mt-6 space-y-3 rounded-xl border border-aura-border bg-aura-warm-white p-5 text-sm shadow-card">
            <p className="flex items-start gap-2.5 text-aura-charcoal">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-aura-burgundy" aria-hidden="true" />
              <span>
                {store?.business_address ||
                  `${store?.business_city || 'Udupi'}, ${store?.business_state || 'Karnataka'}, ${
                    store?.business_country || 'India'
                  }`}
              </span>
            </p>
            {store?.support_email ? (
              <p className="flex items-center gap-2.5 text-aura-charcoal">
                <Mail className="h-4 w-4 shrink-0 text-aura-burgundy" aria-hidden="true" />
                <span>{store.support_email}</span>
              </p>
            ) : null}
            {store?.support_phone ? (
              <p className="flex items-center gap-2.5 text-aura-charcoal">
                <Phone className="h-4 w-4 shrink-0 text-aura-burgundy" aria-hidden="true" />
                <span>{store.support_phone}</span>
              </p>
            ) : null}
            {store?.support_hours ? (
              <p className="text-xs text-aura-muted">Support hours: {store.support_hours}</p>
            ) : null}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-aura-border bg-aura-warm-white p-6 shadow-card lg:col-span-7"
        >
          {error ? <ErrorAlert message={error} /> : null}
          {success ? <SuccessBanner message={success} /> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Your Name" htmlFor="sup-name" required>
              <input
                id="sup-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className={inputClassName}
                required
              />
            </FormField>
            <FormField label="Email Address" htmlFor="sup-email" required>
              <input
                id="sup-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className={inputClassName}
                required
              />
            </FormField>
            <FormField label="Phone (optional)" htmlFor="sup-phone">
              <input
                id="sup-phone"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Order Number (optional)" htmlFor="sup-order">
              <input
                id="sup-order"
                value={form.order_number}
                onChange={(e) => setForm((f) => ({ ...f, order_number: e.target.value }))}
                placeholder="AUR-..."
                className={inputClassName}
              />
            </FormField>
          </div>

          <FormField label="Subject" htmlFor="sup-subject" required>
            <input
              id="sup-subject"
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
              className={inputClassName}
              required
            />
          </FormField>

          <FormField label="Message" htmlFor="sup-message" required>
            <textarea
              id="sup-message"
              rows={4}
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              className={textareaClassName}
              required
            />
          </FormField>

          <Button type="submit" loading={submitting}>
            Send Support Message
          </Button>
        </form>
      </div>
    </div>
  );
}
