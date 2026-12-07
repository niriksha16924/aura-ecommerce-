import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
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

const RETURN_STATUSES = [
  'requested',
  'under_review',
  'approved',
  'rejected',
  'pickup_scheduled',
  'received',
  'refund_initiated',
  'completed',
  'cancelled',
];

const CANCELLATION_STATUSES = ['requested', 'approved', 'rejected', 'completed'];

export function ReturnsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('returns.write');

  const [tab, setTab] = useState('returns');
  const [returnRequests, setReturnRequests] = useState([]);
  const [cancellations, setCancellations] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Review Modal
  const [reviewTarget, setReviewTarget] = useState(null); // { kind: 'return' | 'cancellation', row }
  const [nextStatus, setNextStatus] = useState('');
  const [refundRupees, setRefundRupees] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/admin/returns');
      setReturnRequests(data.returnRequests || []);
      setCancellations(data.cancellationRequests || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load return and cancellation requests.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openReview = (kind, row) => {
    setReviewTarget({ kind, row });
    setNextStatus(row.status);
    setRefundRupees(
      kind === 'return' ? paiseToRupeeInput(row.requested_refund_paise) : ''
    );
    setAdminNotes(row.admin_notes || '');
    setFormError('');
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setFormError('');

    let refundPaise = null;
    if (reviewTarget.kind === 'return' && refundRupees.trim()) {
      refundPaise = parseRupeesToPaise(refundRupees);
      if (Number.isNaN(refundPaise) || refundPaise < 0) {
        setFormError('Enter a valid non-negative INR refund amount.');
        return;
      }
    }

    setSaving(true);
    try {
      if (reviewTarget.kind === 'return') {
        await apiRequest(`/admin/returns/requests/${reviewTarget.row.id}`, {
          method: 'PATCH',
          body: {
            status: nextStatus,
            requested_refund_paise: refundPaise,
            admin_notes: adminNotes.trim() || null,
          },
        });
        setSuccess('Return request updated.');
      } else {
        await apiRequest(`/admin/returns/cancellations/${reviewTarget.row.id}`, {
          method: 'PATCH',
          body: {
            status: nextStatus,
            admin_notes: adminNotes.trim() || null,
          },
        });
        setSuccess('Cancellation request updated.');
      }
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to save review.');
    } finally {
      setSaving(false);
    }
  };

  const filteredReturns =
    statusFilter === 'all'
      ? returnRequests
      : returnRequests.filter((r) => r.status === statusFilter);

  const filteredCancellations =
    statusFilter === 'all'
      ? cancellations
      : cancellations.filter((c) => c.status === statusFilter);

  const returnColumns = [
    {
      key: 'order',
      label: 'Order / Item',
      render: (row) => (
        <div>
          <p className="font-semibold text-aura-charcoal">{row.order?.order_number || '—'}</p>
          <p className="text-xs text-aura-muted">
            {row.order_item?.product_name_snapshot || row.order?.customer_name_snapshot || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'request_type',
      label: 'Type',
      render: (row) => <Badge variant="neutral">{row.request_type.replace('_', ' ')}</Badge>,
    },
    { key: 'reason', label: 'Reason' },
    {
      key: 'requested_refund_paise',
      label: 'Requested Refund',
      cellClassName: 'tabular-nums',
      render: (row) => formatPaiseToINR(row.requested_refund_paise),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.status}>{row.status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'created_at',
      label: 'Requested',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Review',
      render: (row) =>
        canWrite ? (
          <Button size="sm" variant="secondary" onClick={() => openReview('return', row)}>
            Review
          </Button>
        ) : null,
    },
  ];

  const cancellationColumns = [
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
    { key: 'reason', label: 'Reason' },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.status}>{row.status}</Badge>,
    },
    {
      key: 'created_at',
      label: 'Requested',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Review',
      render: (row) =>
        canWrite ? (
          <Button size="sm" variant="secondary" onClick={() => openReview('cancellation', row)}>
            Review
          </Button>
        ) : null,
    },
  ];

  if (loading) return <LoadingState message="Loading return and cancellation requests..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === 'returns' ? 'primary' : 'secondary'}
            onClick={() => {
              setTab('returns');
              setStatusFilter('all');
            }}
          >
            <RotateCcw className="inline h-3.5 w-3.5" /> Return Requests ({returnRequests.length})
          </Button>
          <Button
            size="sm"
            variant={tab === 'cancellations' ? 'primary' : 'secondary'}
            onClick={() => {
              setTab('cancellations');
              setStatusFilter('all');
            }}
          >
            <XCircle className="inline h-3.5 w-3.5" /> Cancellations ({cancellations.length})
          </Button>
        </div>
        <Button size="sm" variant="secondary" onClick={loadData}>
          <RefreshCw className="inline h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {tab === 'returns' ? (
        <DataTable
          columns={returnColumns}
          rows={filteredReturns}
          searchPlaceholder="Search return requests by order or reason..."
          searchKeys={['reason', 'status', (r) => r.order?.order_number]}
          filtersSlot={
            <select
              aria-label="Filter return status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[42px] rounded-lg border border-aura-border bg-aura-warm-white px-3 text-sm"
            >
              <option value="all">All Statuses</option>
              {RETURN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('_', ' ')}
                </option>
              ))}
            </select>
          }
          emptyTitle="No return requests yet"
          emptyDescription="Customer return and refund requests will appear here once submitted."
        />
      ) : (
        <DataTable
          columns={cancellationColumns}
          rows={filteredCancellations}
          searchPlaceholder="Search cancellation requests by order or reason..."
          searchKeys={['reason', 'status', (r) => r.order?.order_number]}
          filtersSlot={
            <select
              aria-label="Filter cancellation status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[42px] rounded-lg border border-aura-border bg-aura-warm-white px-3 text-sm"
            >
              <option value="all">All Statuses</option>
              {CANCELLATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          }
          emptyTitle="No cancellation requests yet"
          emptyDescription="Customer cancellation requests will appear here once submitted."
        />
      )}

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget?.kind === 'return'
            ? `Review Return — ${reviewTarget.row.order?.order_number || ''}`
            : `Review Cancellation — ${reviewTarget?.row.order?.order_number || ''}`
        }
      >
        {reviewTarget ? (
          <form onSubmit={handleSaveReview} className="space-y-4">
            <ErrorAlert message={formError} />
            <div className="rounded-lg border border-aura-border bg-aura-cream/50 p-3 text-xs">
              <p className="font-semibold text-aura-charcoal">Customer Reason</p>
              <p className="mt-1 text-aura-muted">{reviewTarget.row.reason}</p>
            </div>

            <FormField label="Decision Status" htmlFor="ret-status" required>
              <select
                id="ret-status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
                className={selectClassName}
              >
                {(reviewTarget.kind === 'return' ? RETURN_STATUSES : CANCELLATION_STATUSES).map(
                  (s) => (
                    <option key={s} value={s}>
                      {s.replace('_', ' ')}
                    </option>
                  )
                )}
              </select>
            </FormField>

            {reviewTarget.kind === 'return' ? (
              <FormField label="Approved Refund Amount (INR, Optional)" htmlFor="ret-amt">
                <input
                  id="ret-amt"
                  value={refundRupees}
                  onChange={(e) => setRefundRupees(e.target.value)}
                  placeholder="Leave blank if N/A"
                  className={inputClassName}
                />
              </FormField>
            ) : null}

            <FormField label="Admin Notes" htmlFor="ret-notes">
              <textarea
                id="ret-notes"
                rows={3}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                className={textareaClassName}
              />
            </FormField>

            <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
              <Button variant="secondary" onClick={() => setReviewTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save Decision
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
