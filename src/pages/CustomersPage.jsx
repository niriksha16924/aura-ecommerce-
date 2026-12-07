import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError } from '../lib/audit';
import { formatDateTime, formatPaiseToINR } from '../lib/formatters';
import { DataTable } from '../components/ui/DataTable';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ErrorAlert, LoadingState } from '../components/ui/StateViews';

export function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [custOrders, setCustOrders] = useState([]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [custRes, ordRes] = await Promise.all([
        supabase.from('customers').select('*').order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select('id, customer_id, order_status, payment_status, grand_total_paise')
          .neq('order_status', 'cancelled'),
      ]);
      if (custRes.error) throw custRes.error;

      const statsByCustomer = new Map();
      for (const ord of ordRes.data || []) {
        if (!ord.customer_id) continue;
        const curr = statsByCustomer.get(ord.customer_id) || { count: 0, spentPaise: 0 };
        curr.count += 1;
        if (ord.payment_status === 'paid') {
          curr.spentPaise += Number(ord.grand_total_paise || 0);
        }
        statsByCustomer.set(ord.customer_id, curr);
      }

      setCustomers(
        (custRes.data || []).map((c) => ({
          ...c,
          order_count: statsByCustomer.get(c.id)?.count || 0,
          total_spent_paise: statsByCustomer.get(c.id)?.spentPaise || 0,
        }))
      );
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load customers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openDetail = async (cust) => {
    setSelected(cust);
    const [addrRes, ordRes] = await Promise.all([
      supabase.from('customer_addresses').select('*').eq('customer_id', cust.id),
      supabase
        .from('orders')
        .select('id, order_number, order_status, grand_total_paise, placed_at')
        .eq('customer_id', cust.id)
        .order('placed_at', { ascending: false }),
    ]);
    setAddresses(addrRes.data || []);
    setCustOrders(ordRes.data || []);
  };

  const columns = [
    {
      key: 'full_name',
      label: 'Customer',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium text-aura-charcoal">{row.full_name}</p>
          <p className="text-xs text-aura-muted">{row.email || row.phone || '—'}</p>
        </div>
      ),
    },
    {
      key: 'is_guest',
      label: 'Type',
      render: (row) => <Badge variant="neutral">{row.is_guest ? 'Guest' : 'Registered'}</Badge>,
    },
    { key: 'order_count', label: 'Orders', sortable: true, cellClassName: 'tabular-nums' },
    {
      key: 'total_spent_paise',
      label: 'Verified Spend',
      sortable: true,
      cellClassName: 'tabular-nums font-medium',
      render: (row) => formatPaiseToINR(row.total_spent_paise),
    },
    {
      key: 'created_at',
      label: 'Joined',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Details',
      render: (row) => (
        <Button size="sm" variant="secondary" onClick={() => openDetail(row)}>
          <Eye className="inline h-3.5 w-3.5" /> View
        </Button>
      ),
    },
  ];

  if (loading) return <LoadingState message="Loading customer directory..." />;

  return (
    <div className="space-y-5">
      <p className="text-sm text-aura-muted">
        Admin view of customer profiles and derived order totals. Public customer registration is
        excluded from Phase 1.
      </p>
      <ErrorAlert message={error} onDismiss={() => setError('')} />

      <DataTable
        columns={columns}
        rows={customers}
        searchPlaceholder="Search customers by name, email, or phone..."
        searchKeys={['full_name', 'email', 'phone']}
        emptyTitle="No customers recorded yet"
        emptyDescription="Customer records will populate once registered accounts or guest orders exist."
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.full_name || 'Customer Details'}
        subtitle={selected ? `${selected.email || ''} ${selected.phone || ''}` : ''}
      >
        {selected ? (
          <div className="space-y-5 text-sm">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                Saved Addresses ({addresses.length})
              </p>
              {addresses.length === 0 ? (
                <p className="text-xs text-aura-muted">No saved addresses.</p>
              ) : (
                <div className="space-y-2">
                  {addresses.map((a) => (
                    <div key={a.id} className="rounded-lg border border-aura-border bg-aura-cream/50 p-3 text-xs">
                      <p className="font-semibold">
                        {a.recipient_name} ({a.label || 'Address'})
                      </p>
                      <p>
                        {a.line1}
                        {a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} — {a.postal_code}
                      </p>
                      <p className="text-aura-muted">Phone: {a.phone}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                Order History ({custOrders.length})
              </p>
              {custOrders.length === 0 ? (
                <p className="text-xs text-aura-muted">No orders for this customer yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {custOrders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between rounded-lg border border-aura-border px-3 py-2">
                      <span>{o.order_number}</span>
                      <span className="tabular-nums font-medium">{formatPaiseToINR(o.grand_total_paise)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
