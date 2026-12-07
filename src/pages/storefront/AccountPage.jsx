import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bell, LogOut, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDateTime, formatPaiseToINR } from '../../lib/formatters';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { FormField, inputClassName, selectClassName, textareaClassName } from '../../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../../components/ui/StateViews';

const EMPTY_ADDR = {
  label: 'Home',
  recipient_name: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  is_default: false,
};

export function AccountPage({ initialTab = 'profile' }) {
  const { orderNumber } = useParams();
  const navigate = useNavigate();
  const { user, signOut, refreshIdentity } = useAuth();

  const [tab, setTab] = useState(orderNumber ? 'orders' : initialTab);
  const [userModel, setUserModel] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [notifications, setNotifications] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Profile form
  const [profileForm, setProfileForm] = useState({ full_name: '', phone: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  // Address modal
  const [addrModal, setAddrModal] = useState(false);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDR);
  const [savingAddr, setSavingAddr] = useState(false);

  // Return / cancel modal
  const [requestModal, setRequestModal] = useState(null); // { type: 'cancel' | 'return', orderNumber }
  const [requestReason, setRequestReason] = useState('');
  const [requestType, setRequestType] = useState('return');
  const [submittingReq, setSubmittingReq] = useState(false);

  useEffect(() => {
    if (!user) {
      navigate('/login', { state: { from: '/account' }, replace: true });
    }
  }, [user, navigate]);

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [meRes, addrRes, ordRes, notifRes] = await Promise.all([
        apiRequest('/auth/me'),
        apiRequest('/customer/addresses'),
        apiRequest('/customer/orders'),
        apiRequest('/customer/notifications'),
      ]);
      setUserModel(meRes.user);
      setProfileForm({
        full_name: meRes.user?.full_name || '',
        phone: meRes.user?.phone || '',
      });
      setAddresses(addrRes.addresses || []);
      setOrders(ordRes.orders || []);
      setNotifications(notifRes.notifications || []);

      if (orderNumber) {
        const ordDetail = await apiRequest(`/customer/orders/${encodeURIComponent(orderNumber)}`);
        setSelectedOrder(ordDetail.order);
      } else {
        setSelectedOrder(null);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load account details.');
    } finally {
      setLoading(false);
    }
  }, [user, orderNumber]);

  useEffect(() => {
    loadAccountData();
  }, [loadAccountData]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSavingProfile(true);
    try {
      const res = await apiRequest('/auth/me', {
        method: 'PATCH',
        body: {
          full_name: profileForm.full_name.trim() || undefined,
          phone: profileForm.phone.trim() || null,
        },
      });
      setUserModel(res.user);
      await refreshIdentity();
      setSuccess('Profile updated.');
    } catch (err) {
      setError(err?.message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateAddress = async (e) => {
    e.preventDefault();
    setSavingAddr(true);
    setError('');
    try {
      await apiRequest('/customer/addresses', { method: 'POST', body: addrForm });
      setAddrModal(false);
      setAddrForm(EMPTY_ADDR);
      setSuccess('Address saved.');
      await loadAccountData();
    } catch (err) {
      setError(err?.message || 'Could not save address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (id) => {
    try {
      await apiRequest(`/customer/addresses/${id}`, { method: 'DELETE' });
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err?.message || 'Could not delete address.');
    }
  };

  const handleSubmitOrderRequest = async (e) => {
    e.preventDefault();
    if (!requestModal || !requestReason.trim()) return;
    setSubmittingReq(true);
    setError('');
    try {
      if (requestModal.type === 'cancel') {
        await apiRequest(`/customer/orders/${encodeURIComponent(requestModal.orderNumber)}/cancel`, {
          method: 'POST',
          body: { reason: requestReason.trim() },
        });
        setSuccess('Cancellation request submitted.');
      } else {
        await apiRequest(`/customer/orders/${encodeURIComponent(requestModal.orderNumber)}/return`, {
          method: 'POST',
          body: { request_type: requestType, reason: requestReason.trim() },
        });
        setSuccess('Return request submitted.');
      }
      setRequestModal(null);
      setRequestReason('');
      await loadAccountData();
    } catch (err) {
      setError(err?.message || 'Could not submit request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleMarkNotificationRead = async (id) => {
    await apiRequest(`/customer/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  if (!user) return null;
  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <LoadingState message="Loading your AURA account..." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-aura-border pb-6">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-aura-charcoal">
            My Account
          </h1>
          <p className="mt-1 text-sm text-aura-muted">
            {userModel?.full_name || user.email} · {userModel?.account_type || 'customer'}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            await signOut();
            navigate('/');
          }}
        >
          <LogOut className="inline h-4 w-4" aria-hidden="true" /> Sign Out
        </Button>
      </div>

      {error ? (
        <div className="mt-5">
          <ErrorAlert message={error} />
        </div>
      ) : null}
      {success ? (
        <div className="mt-5">
          <SuccessBanner message={success} />
        </div>
      ) : null}

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: 'profile', label: 'Profile', icon: User },
          { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
          { id: 'addresses', label: `Addresses (${addresses.length})`, icon: MapPin },
          { id: 'notifications', label: `Notifications (${notifications.filter((n) => !n.is_read).length})`, icon: Bell },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSelectedOrder(null);
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'border-aura-burgundy bg-aura-burgundy text-white'
                  : 'border-aura-border bg-aura-warm-white text-aura-charcoal hover:border-aura-burgundy'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-8">
        {tab === 'profile' ? (
          <form
            onSubmit={handleSaveProfile}
            className="max-w-lg space-y-4 rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card"
          >
            <h2 className="font-serif text-xl font-semibold text-aura-charcoal">Profile Details</h2>
            <FormField label="Email" htmlFor="prof-email">
              <input id="prof-email" value={user.email || ''} disabled className={inputClassName} />
            </FormField>
            <FormField label="Full Name" htmlFor="prof-name">
              <input
                id="prof-name"
                value={profileForm.full_name}
                onChange={(e) => setProfileForm((p) => ({ ...p, full_name: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Phone" htmlFor="prof-phone">
              <input
                id="prof-phone"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 9876543210"
                className={inputClassName}
              />
            </FormField>
            <Button type="submit" loading={savingProfile}>
              Save Changes
            </Button>
          </form>
        ) : null}

        {tab === 'addresses' ? (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-aura-charcoal">
                Saved Shipping Addresses
              </h2>
              <Button size="sm" onClick={() => setAddrModal(true)}>
                <Plus className="inline h-4 w-4" aria-hidden="true" /> Add Address
              </Button>
            </div>
            {addresses.length === 0 ? (
              <p className="rounded-xl border border-dashed border-aura-border bg-aura-warm-white p-8 text-center text-sm text-aura-muted">
                No addresses saved yet.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="rounded-xl border border-aura-border bg-aura-warm-white p-5 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-aura-charcoal">
                          {addr.label || 'Address'} — {addr.recipient_name}
                        </p>
                        {addr.is_default ? <Badge variant="primary">Default</Badge> : null}
                      </div>
                      <button
                        type="button"
                        aria-label="Delete address"
                        onClick={() => handleDeleteAddress(addr.id)}
                        className="text-aura-muted hover:text-aura-error"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-2 text-sm text-aura-muted">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}
                      <br />
                      {addr.city}, {addr.state} — {addr.postal_code}
                      <br />
                      Phone: {addr.phone}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'orders' ? (
          selectedOrder ? (
            <div className="space-y-5 rounded-xl border border-aura-border bg-aura-warm-white p-6 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-aura-border pb-4">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrder(null);
                      navigate('/account/orders');
                    }}
                    className="text-xs font-semibold text-aura-burgundy hover:underline"
                  >
                    ← Back to Orders
                  </button>
                  <h2 className="mt-1 font-mono text-xl font-bold text-aura-charcoal">
                    {selectedOrder.order_number}
                  </h2>
                  <p className="text-xs text-aura-muted">
                    Placed {formatDateTime(selectedOrder.placed_at)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="primary">{selectedOrder.order_status}</Badge>
                  <Badge variant="neutral">{selectedOrder.payment_status}</Badge>
                </div>
              </div>

              <ul className="divide-y divide-aura-border text-sm">
                {(selectedOrder.order_items || []).map((oi) => (
                  <li key={oi.id} className="flex justify-between py-2.5">
                    <span>
                      {oi.product_name_snapshot} ({oi.sku_snapshot}) × {oi.quantity}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatPaiseToINR(oi.line_total_paise)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-3 border-t border-aura-border pt-4">
                {['pending', 'confirmed', 'processing'].includes(selectedOrder.order_status) ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setRequestModal({ type: 'cancel', orderNumber: selectedOrder.order_number })
                    }
                  >
                    Request Cancellation
                  </Button>
                ) : null}
                {['delivered', 'return_requested'].includes(selectedOrder.order_status) ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setRequestModal({ type: 'return', orderNumber: selectedOrder.order_number })
                    }
                  >
                    Request Return / Exchange
                  </Button>
                ) : null}
              </div>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-aura-border bg-aura-warm-white p-8 text-center">
              <p className="font-serif text-lg text-aura-charcoal">No orders placed yet</p>
              <Link to="/shop" className="mt-2 inline-block text-sm font-semibold text-aura-burgundy hover:underline">
                Start shopping →
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-aura-border bg-aura-warm-white p-5 shadow-card"
                >
                  <div>
                    <p className="font-mono text-sm font-bold text-aura-charcoal">
                      {ord.order_number}
                    </p>
                    <p className="text-xs text-aura-muted">
                      {formatDateTime(ord.placed_at)} · {(ord.order_items || []).length} line item(s)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge variant="primary">{ord.order_status}</Badge>
                    <span className="text-sm font-bold text-aura-charcoal tabular-nums">
                      {formatPaiseToINR(ord.grand_total_paise)}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/account/orders/${ord.order_number}`)}
                    >
                      Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : null}

        {tab === 'notifications' ? (
          notifications.length === 0 ? (
            <p className="rounded-xl border border-dashed border-aura-border bg-aura-warm-white p-8 text-center text-sm text-aura-muted">
              No notifications yet.
            </p>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
                    n.is_read
                      ? 'border-aura-border bg-aura-warm-white/60 text-aura-muted'
                      : 'border-aura-sand bg-aura-warm-white text-aura-charcoal shadow-card'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold">{n.title}</p>
                    <p className="mt-1 text-xs">{n.message}</p>
                    <p className="mt-1 text-[11px] text-aura-taupe">{formatDateTime(n.created_at)}</p>
                  </div>
                  {!n.is_read ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleMarkNotificationRead(n.id)}
                    >
                      Mark read
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )
        ) : null}
      </div>

      {/* Add Address Modal */}
      <Modal open={addrModal} onClose={() => setAddrModal(false)} title="Add Shipping Address">
        <form onSubmit={handleCreateAddress} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Label" htmlFor="addr-label">
              <input
                id="addr-label"
                value={addrForm.label}
                onChange={(e) => setAddrForm((a) => ({ ...a, label: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Recipient Name" htmlFor="addr-rec" required>
              <input
                id="addr-rec"
                value={addrForm.recipient_name}
                onChange={(e) => setAddrForm((a) => ({ ...a, recipient_name: e.target.value }))}
                className={inputClassName}
                required
              />
            </FormField>
            <FormField label="Phone" htmlFor="addr-phone" required>
              <input
                id="addr-phone"
                value={addrForm.phone}
                onChange={(e) => setAddrForm((a) => ({ ...a, phone: e.target.value }))}
                className={inputClassName}
                required
              />
            </FormField>
            <FormField label="PIN Code" htmlFor="addr-pin" required>
              <input
                id="addr-pin"
                value={addrForm.postal_code}
                onChange={(e) => setAddrForm((a) => ({ ...a, postal_code: e.target.value }))}
                className={inputClassName}
                required
              />
            </FormField>
          </div>
          <FormField label="Address Line 1" htmlFor="addr-l1" required>
            <input
              id="addr-l1"
              value={addrForm.line1}
              onChange={(e) => setAddrForm((a) => ({ ...a, line1: e.target.value }))}
              className={inputClassName}
              required
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="City" htmlFor="addr-city" required>
              <input
                id="addr-city"
                value={addrForm.city}
                onChange={(e) => setAddrForm((a) => ({ ...a, city: e.target.value }))}
                className={inputClassName}
                required
              />
            </FormField>
            <FormField label="State" htmlFor="addr-state" required>
              <input
                id="addr-state"
                value={addrForm.state}
                onChange={(e) => setAddrForm((a) => ({ ...a, state: e.target.value }))}
                className={inputClassName}
                required
              />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-xs text-aura-charcoal">
            <input
              type="checkbox"
              checked={addrForm.is_default}
              onChange={(e) => setAddrForm((a) => ({ ...a, is_default: e.target.checked }))}
            />
            Set as default shipping address
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddrModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingAddr}>
              Save Address
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel / Return Modal */}
      <Modal
        open={Boolean(requestModal)}
        onClose={() => setRequestModal(null)}
        title={
          requestModal?.type === 'cancel' ? 'Request Order Cancellation' : 'Request Return / Exchange'
        }
      >
        <form onSubmit={handleSubmitOrderRequest} className="space-y-4">
          {requestModal?.type === 'return' ? (
            <FormField label="Request Type" htmlFor="req-type">
              <select
                id="req-type"
                value={requestType}
                onChange={(e) => setRequestType(e.target.value)}
                className={selectClassName}
              >
                <option value="return">Return & Refund</option>
                <option value="exchange">Exchange</option>
                <option value="refund_only">Refund Only</option>
              </select>
            </FormField>
          ) : null}
          <FormField label="Reason" htmlFor="req-reason" required>
            <textarea
              id="req-reason"
              rows={3}
              value={requestReason}
              onChange={(e) => setRequestReason(e.target.value)}
              placeholder="Please describe your reason..."
              className={textareaClassName}
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRequestModal(null)}>
              Close
            </Button>
            <Button type="submit" loading={submittingReq}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
