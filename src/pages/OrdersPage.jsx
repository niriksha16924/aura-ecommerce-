import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import { formatBpsToPercent, formatDateTime, formatPaiseToINR } from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, selectClassName, textareaClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
  'returned',
];

export function OrdersPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('orders.write');

  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Order Detail Modal
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailData, setDetailData] = useState({
    items: [],
    history: [],
    payments: [],
    refunds: [],
    shipments: [],
  });
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [updating, setUpdating] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase
        .from('orders')
        .select('*')
        .order('placed_at', { ascending: false });
      if (err) throw err;
      setOrders(data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load orders.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const openOrderDetail = async (ord) => {
    setSelectedOrder(ord);
    setNextStatus(ord.order_status);
    setStatusNote('');
    setAdminNotes(ord.admin_notes || '');
    setDetailError('');
    setDetailLoading(true);
    try {
      const [itemsRes, histRes, payRes, refRes, shipRes] = await Promise.all([
        supabase.from('order_items').select('*').eq('order_id', ord.id).order('created_at'),
        supabase
          .from('order_status_history')
          .select('*, changer:profiles(email)')
          .eq('order_id', ord.id)
          .order('created_at', { ascending: false }),
        supabase.from('payments').select('*').eq('order_id', ord.id),
        supabase.from('refunds').select('*').eq('order_id', ord.id),
        supabase.from('shipments').select('*').eq('order_id', ord.id),
      ]);
      if (itemsRes.error) throw itemsRes.error;
      setDetailData({
        items: itemsRes.data || [],
        history: histRes.data || [],
        payments: payRes.data || [],
        refunds: refRes.data || [],
        shipments: shipRes.data || [],
      });
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Failed to load order details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUpdateOrder = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setDetailError('');
    setUpdating(true);
    try {
      if (nextStatus !== selectedOrder.order_status) {
        const { error: rpcErr } = await supabase.rpc('update_order_status', {
          p_order_id: selectedOrder.id,
          p_to_status: nextStatus,
          p_note: statusNote.trim() || null,
        });
        if (rpcErr) throw rpcErr;
      }

      if ((adminNotes.trim() || null) !== (selectedOrder.admin_notes || null)) {
        const { error: upErr } = await supabase
          .from('orders')
          .update({ admin_notes: adminNotes.trim() || null })
          .eq('id', selectedOrder.id);
        if (upErr) throw upErr;
        await logAdminActivity('order.notes_update', 'orders', selectedOrder.id, {
          order_number: selectedOrder.order_number,
        });
      }

      setSuccess(`Order ${selectedOrder.order_number} updated.`);
      await loadOrders();
      const { data: refreshed } = await supabase
        .from('orders')
        .select('*')
        .eq('id', selectedOrder.id)
        .single();
      if (refreshed) await openOrderDetail(refreshed);
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Failed to update order.'));
    } finally {
      setUpdating(false);
    }
  };

  const filtered =
    statusFilter === 'all' ? orders : orders.filter((o) => o.order_status === statusFilter);

  const columns = [
    { key: 'order_number', label: 'Order #', sortable: true, cellClassName: 'font-semibold' },
    {
      key: 'customer_name_snapshot',
      label: 'Customer',
      render: (row) => (
        <div>
          <p className="font-medium text-aura-charcoal">{row.customer_name_snapshot}</p>
          <p className="text-xs text-aura-muted">{row.customer_email_snapshot || row.customer_phone_snapshot || 'Guest'}</p>
        </div>
      ),
    },
    {
      key: 'order_status',
      label: 'Order Status',
      render: (row) => <Badge status={row.order_status}>{row.order_status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'payment_status',
      label: 'Payment',
      render: (row) => <Badge status={row.payment_status}>{row.payment_status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'fulfillment_status',
      label: 'Fulfillment',
      render: (row) => <Badge status={row.fulfillment_status}>{row.fulfillment_status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'grand_total_paise',
      label: 'Total',
      sortable: true,
      cellClassName: 'tabular-nums font-semibold',
      render: (row) => formatPaiseToINR(row.grand_total_paise),
    },
    {
      key: 'placed_at',
      label: 'Placed',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.placed_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Inspect',
      render: (row) => (
        <Button size="sm" variant="secondary" onClick={() => openOrderDetail(row)}>
          <Eye className="inline h-3.5 w-3.5" /> View
        </Button>
      ),
    },
  ];

  if (loading) return <LoadingState message="Loading orders..." />;

  return (
    <div className="space-y-5">
      <p className="text-sm text-aura-muted">
        Order records and immutable historical snapshots. Checkout, payment capture, and courier
        integrations are excluded from Phase 1.
      </p>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <DataTable
        columns={columns}
        rows={filtered}
        searchPlaceholder="Search orders by order number or customer..."
        searchKeys={['order_number', 'customer_name_snapshot', 'customer_email_snapshot']}
        filtersSlot={
          <select
            aria-label="Filter by order status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[42px] rounded-lg border border-aura-border bg-aura-warm-white px-3 text-sm"
          >
            <option value="all">All Order Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
        }
        emptyTitle="No orders recorded yet"
        emptyDescription="Genuine customer orders will appear here once the storefront checkout phase is connected."
      />

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order ${selectedOrder.order_number}` : ''}
        subtitle={selectedOrder ? `Placed ${formatDateTime(selectedOrder.placed_at)}` : ''}
        maxWidth="max-w-4xl"
      >
        {selectedOrder ? (
          detailLoading ? (
            <LoadingState message="Loading order snapshots..." />
          ) : (
            <div className="space-y-5 text-sm">
              <ErrorAlert message={detailError} onDismiss={() => setDetailError('')} />

              {/* Immutable Totals & Snapshot */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-aura-border bg-aura-cream/50 p-4">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                    Customer Snapshot
                  </p>
                  <p className="font-semibold text-aura-charcoal">{selectedOrder.customer_name_snapshot}</p>
                  <p className="text-xs text-aura-muted">{selectedOrder.customer_email_snapshot || '—'}</p>
                  <p className="text-xs text-aura-muted">{selectedOrder.customer_phone_snapshot || '—'}</p>
                </div>

                <div className="rounded-xl border border-aura-border bg-aura-cream/50 p-4 tabular-nums">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                    Financial Snapshot (Immutable)
                  </p>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatPaiseToINR(selectedOrder.subtotal_paise)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Discount</span>
                      <span>-{formatPaiseToINR(selectedOrder.discount_paise)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Shipping</span>
                      <span>{formatPaiseToINR(selectedOrder.shipping_paise)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tax</span>
                      <span>{formatPaiseToINR(selectedOrder.tax_paise)}</span>
                    </div>
                    <div className="flex justify-between border-t border-aura-border pt-1 font-semibold text-aura-charcoal">
                      <span>Grand Total</span>
                      <span>{formatPaiseToINR(selectedOrder.grand_total_paise)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Order Line Items Snapshot */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                  Order Items (Historical Snapshots)
                </p>
                {detailData.items.length === 0 ? (
                  <p className="text-xs text-aura-muted">No line items recorded.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-aura-border">
                    <table className="min-w-full divide-y divide-aura-border text-xs">
                      <thead className="bg-aura-cream text-aura-muted">
                        <tr>
                          <th className="px-3 py-2 text-left">Item</th>
                          <th className="px-3 py-2 text-left">SKU</th>
                          <th className="px-3 py-2 text-left">Qty</th>
                          <th className="px-3 py-2 text-left">Unit Price</th>
                          <th className="px-3 py-2 text-left">Tax Snapshot</th>
                          <th className="px-3 py-2 text-left">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-aura-border">
                        {detailData.items.map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2 font-medium">{item.product_name_snapshot}</td>
                            <td className="px-3 py-2 text-aura-muted">{item.sku_snapshot}</td>
                            <td className="px-3 py-2 tabular-nums">{item.quantity}</td>
                            <td className="px-3 py-2 tabular-nums">{formatPaiseToINR(item.unit_price_paise)}</td>
                            <td className="px-3 py-2 tabular-nums">
                              {item.igst_bps_snapshot !== null
                                ? `IGST ${formatBpsToPercent(item.igst_bps_snapshot)}`
                                : item.cgst_bps_snapshot !== null
                                  ? `CGST ${formatBpsToPercent(item.cgst_bps_snapshot)} + SGST ${formatBpsToPercent(item.sgst_bps_snapshot)}`
                                  : 'None'}
                            </td>
                            <td className="px-3 py-2 font-semibold tabular-nums">
                              {formatPaiseToINR(item.line_total_paise)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Payments, Refunds & Shipments Foundations */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-aura-border bg-aura-cream/40 p-3">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                    Payments & Refunds ({detailData.payments.length} / {detailData.refunds.length})
                  </p>
                  {detailData.payments.length === 0 && detailData.refunds.length === 0 ? (
                    <p className="text-xs text-aura-muted">No payment or refund records yet.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {detailData.payments.map((p) => (
                        <li key={p.id} className="flex items-center justify-between">
                          <span>
                            {p.provider} ({p.payment_method || 'pending'})
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatPaiseToINR(p.amount_paise)} · {p.status}
                          </span>
                        </li>
                      ))}
                      {detailData.refunds.map((rf) => (
                        <li key={rf.id} className="flex items-center justify-between text-aura-error">
                          <span>Refund ({rf.status})</span>
                          <span className="font-semibold tabular-nums">
                            -{formatPaiseToINR(rf.amount_paise)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-aura-border bg-aura-cream/40 p-3">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                    Shipments ({detailData.shipments.length})
                  </p>
                  {detailData.shipments.length === 0 ? (
                    <p className="text-xs text-aura-muted">No shipment records created yet.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {detailData.shipments.map((sh) => (
                        <li key={sh.id} className="flex items-center justify-between">
                          <span>{sh.courier_provider || 'Courier pending'}</span>
                          <span className="font-semibold">
                            {sh.tracking_number || 'No AWB'} · {sh.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Status & Notes Update */}
              {canWrite ? (
                <form
                  onSubmit={handleUpdateOrder}
                  className="space-y-3 rounded-xl border border-aura-border bg-aura-cream/40 p-4"
                >
                  <p className="font-semibold text-aura-charcoal">Update Status / Notes</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Order Status" htmlFor="ord-status">
                      <select
                        id="ord-status"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className={selectClassName}
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <FormField label="Status Transition Note" htmlFor="ord-note">
                      <input
                        id="ord-note"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Optional reason for audit history"
                        className="w-full min-h-[42px] rounded-lg border border-aura-border bg-aura-warm-white px-3 text-sm"
                      />
                    </FormField>
                  </div>
                  <FormField label="Admin Internal Notes" htmlFor="ord-admin-notes">
                    <textarea
                      id="ord-admin-notes"
                      rows={2}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      className={textareaClassName}
                    />
                  </FormField>
                  <div className="flex justify-end">
                    <Button type="submit" loading={updating}>
                      Save Order Update
                    </Button>
                  </div>
                </form>
              ) : null}

              {/* Status History */}
              {detailData.history.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                    Status History
                  </p>
                  <ul className="space-y-1.5 text-xs">
                    {detailData.history.map((h) => (
                      <li key={h.id} className="rounded-lg border border-aura-border px-3 py-2">
                        <span className="font-semibold">
                          {h.from_status || 'new'} → {h.to_status}
                        </span>{' '}
                        by {h.changer?.email || 'System'} on {formatDateTime(h.created_at)}
                        {h.note ? <span className="block text-aura-muted">Note: {h.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )
        ) : null}
      </Modal>
    </div>
  );
}
