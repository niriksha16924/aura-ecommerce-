import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { supabase } from '../lib/supabase';
import { formatSupabaseError } from '../lib/audit';
import {
  formatDateTime,
  formatPaiseToINR,
  paiseToRupeeInput,
  parseRupeesToPaise,
} from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, selectClassName, textareaClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';

const REFUND_STATUSES = ['pending', 'approved', 'processed', 'rejected', 'failed'];

export function PaymentsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('payments.write');

  const [tab, setTab] = useState('payments');
  const [payments, setPayments] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create Refund Foundation Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    order_id: '',
    payment_id: '',
    amount_rupees: '',
    reason: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Update Refund Status Modal
  const [selectedRefund, setSelectedRefund] = useState(null);
  const [nextStatus, setNextStatus] = useState('pending');
  const [providerRefundId, setProviderRefundId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [payData, ordRes] = await Promise.all([
        apiRequest('/admin/payments'),
        supabase
          ? supabase
              .from('orders')
              .select('id, order_number, customer_name_snapshot, grand_total_paise')
              .order('placed_at', { ascending: false })
              .limit(100)
          : Promise.resolve({ data: [] }),
      ]);
      setPayments(payData.payments || []);
      setRefunds(payData.refunds || []);
      setOrders(ordRes.data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load payment and refund records.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateRefund = () => {
    const defaultOrder = orders[0] || null;
    setCreateForm({
      order_id: defaultOrder?.id || '',
      payment_id: '',
      amount_rupees: defaultOrder ? paiseToRupeeInput(defaultOrder.grand_total_paise) : '',
      reason: '',
    });
    setFormError('');
    setCreateOpen(true);
  };

  const handleCreateRefund = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!createForm.order_id) {
      setFormError('Select an order.');
      return;
    }
    const amountPaise = parseRupeesToPaise(createForm.amount_rupees);
    if (!amountPaise || Number.isNaN(amountPaise) || amountPaise <= 0) {
      setFormError('Enter a valid positive INR refund amount.');
      return;
    }
    if (createForm.reason.trim().length < 3) {
      setFormError('Enter a reason of at least 3 characters.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/admin/payments/refunds', {
        method: 'POST',
        body: {
          order_id: createForm.order_id,
          payment_id: createForm.payment_id || null,
          amount_paise: amountPaise,
          reason: createForm.reason.trim(),
        },
      });
      setSuccess('Refund foundation record created.');
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to create refund record.');
    } finally {
      setSaving(false);
    }
  };

  const openEditRefund = (row) => {
    setSelectedRefund(row);
    setNextStatus(row.status);
    setProviderRefundId(row.provider_refund_id || '');
    setFormError('');
  };

  const handleUpdateRefund = async (e) => {
    e.preventDefault();
    if (!selectedRefund) return;
    setFormError('');
    setSaving(true);
    try {
      await apiRequest(`/admin/payments/refunds/${selectedRefund.id}`, {
        method: 'PATCH',
        body: {
          status: nextStatus,
          provider_refund_id: providerRefundId.trim() || null,
        },
      });
      setSuccess('Refund status updated.');
      setSelectedRefund(null);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to update refund status.');
    } finally {
      setSaving(false);
    }
  };

  const paymentColumns = [
    {
      key: 'order',
      label: 'Order',
      render: (row) => (
        <div>
          <p className="font-semibold text-aura-charcoal">{row.order?.order_number || '—'}</p>
          <p className="text-xs text-aura-muted">{row.order?.customer_name_snapshot || '—'}</p>
        </div>
      ),
    },
    {
      key: 'provider',
      label: 'Provider / Method',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium uppercase">{row.provider}</p>
          <p className="text-aura-muted">{row.payment_method || 'Unassigned'}</p>
        </div>
      ),
    },
    {
      key: 'provider_payment_id',
      label: 'Reference ID',
      render: (row) => (
        <code className="text-xs text-aura-muted">
          {row.provider_payment_id || row.provider_order_id || '—'}
        </code>
      ),
    },
    {
      key: 'amount_paise',
      label: 'Amount',
      sortable: true,
      cellClassName: 'tabular-nums font-semibold',
      render: (row) => formatPaiseToINR(row.amount_paise),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.status}>{row.status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'recorded_at',
      label: 'Recorded',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.recorded_at)}</span>,
    },
  ];

  const refundColumns = [
    {
      key: 'order',
      label: 'Order',
      render: (row) => (
        <div>
          <p className="font-semibold text-aura-charcoal">{row.order?.order_number || '—'}</p>
          <p className="text-xs text-aura-muted">{row.order?.customer_name_snapshot || '—'}</p>
        </div>
      ),
    },
    {
      key: 'amount_paise',
      label: 'Refund Amount',
      sortable: true,
      cellClassName: 'tabular-nums font-semibold',
      render: (row) => formatPaiseToINR(row.amount_paise),
    },
    { key: 'reason', label: 'Reason' },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.status}>{row.status}</Badge>,
    },
    {
      key: 'created_at',
      label: 'Created',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) =>
        canWrite ? (
          <Button size="sm" variant="secondary" onClick={() => openEditRefund(row)}>
            Review
          </Button>
        ) : null,
    },
  ];

  if (loading) return <LoadingState message="Loading payment and refund records..." />;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-aura-border bg-aura-warm-white p-4 text-xs text-aura-muted">
        <strong className="text-aura-charcoal">Phase 2 Foundation Only:</strong> Displays genuine
        payment and refund database records. Live Razorpay payment capture, webhooks, and automated
        refunds are deferred to Phase 5.
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === 'payments' ? 'primary' : 'secondary'}
            onClick={() => setTab('payments')}
          >
            <CreditCard className="inline h-3.5 w-3.5" /> Payment Records ({payments.length})
          </Button>
          <Button
            size="sm"
            variant={tab === 'refunds' ? 'primary' : 'secondary'}
            onClick={() => setTab('refunds')}
          >
            <RotateCcw className="inline h-3.5 w-3.5" /> Refund Foundations ({refunds.length})
          </Button>
        </div>

        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={loadData}>
            <RefreshCw className="inline h-3.5 w-3.5" /> Refresh
          </Button>
          {canWrite && tab === 'refunds' ? (
            <Button size="sm" onClick={openCreateRefund} disabled={orders.length === 0}>
              <Plus className="inline h-3.5 w-3.5" /> Record Refund Request
            </Button>
          ) : null}
        </div>
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {tab === 'payments' ? (
        <DataTable
          columns={paymentColumns}
          rows={payments}
          searchPlaceholder="Search payments by order number, provider, or ID..."
          searchKeys={[
            'provider',
            'payment_method',
            'provider_payment_id',
            (r) => r.order?.order_number,
            (r) => r.order?.customer_name_snapshot,
          ]}
          emptyTitle="No payment records recorded yet"
          emptyDescription="Payment records will appear here once checkout and Phase 5 Razorpay integration are active."
        />
      ) : (
        <DataTable
          columns={refundColumns}
          rows={refunds}
          searchPlaceholder="Search refunds by order number or reason..."
          searchKeys={['reason', 'status', (r) => r.order?.order_number]}
          emptyTitle="No refund records recorded yet"
          emptyDescription="Refund foundation records can be tracked here when genuine orders exist."
        />
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Record Refund Foundation">
        <form onSubmit={handleCreateRefund} className="space-y-4">
          <ErrorAlert message={formError} />
          <FormField label="Order" htmlFor="rf-order" required>
            <select
              id="rf-order"
              value={createForm.order_id}
              onChange={(e) => {
                const ord = orders.find((o) => o.id === e.target.value);
                setCreateForm((f) => ({
                  ...f,
                  order_id: e.target.value,
                  amount_rupees: ord ? paiseToRupeeInput(ord.grand_total_paise) : f.amount_rupees,
                }));
              }}
              className={selectClassName}
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.order_number} — {o.customer_name_snapshot} ({formatPaiseToINR(o.grand_total_paise)})
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Refund Amount (INR)" htmlFor="rf-amount" required>
            <input
              id="rf-amount"
              value={createForm.amount_rupees}
              onChange={(e) => setCreateForm((f) => ({ ...f, amount_rupees: e.target.value }))}
              placeholder="e.g. 999.00"
              className={inputClassName}
            />
          </FormField>

          <FormField label="Reason" htmlFor="rf-reason" required>
            <textarea
              id="rf-reason"
              rows={3}
              value={createForm.reason}
              onChange={(e) => setCreateForm((f) => ({ ...f, reason: e.target.value }))}
              className={textareaClassName}
            />
          </FormField>

          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Refund Record
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(selectedRefund)}
        onClose={() => setSelectedRefund(null)}
        title={`Review Refund — ${selectedRefund?.order?.order_number || ''}`}
      >
        {selectedRefund ? (
          <form onSubmit={handleUpdateRefund} className="space-y-4">
            <ErrorAlert message={formError} />
            <p className="text-sm text-aura-charcoal">
              Amount: <strong className="tabular-nums">{formatPaiseToINR(selectedRefund.amount_paise)}</strong>
            </p>
            <p className="text-xs text-aura-muted">Reason: {selectedRefund.reason}</p>

            <FormField label="Refund Status" htmlFor="rf-status" required>
              <select
                id="rf-status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
                className={selectClassName}
              >
                {REFUND_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="External / Gateway Reference (Optional)" htmlFor="rf-ref">
              <input
                id="rf-ref"
                value={providerRefundId}
                onChange={(e) => setProviderRefundId(e.target.value)}
                placeholder="Populated once gateway refund executes"
                className={inputClassName}
              />
            </FormField>

            <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
              <Button variant="secondary" onClick={() => setSelectedRefund(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Update Refund Status
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
