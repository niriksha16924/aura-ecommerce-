import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Boxes, IndianRupee, ShoppingBag } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatSupabaseError } from '../lib/audit';
import { formatPaiseToINR } from '../lib/formatters';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { DataTable } from '../components/ui/DataTable';
import { ErrorAlert, LoadingState } from '../components/ui/StateViews';

export function ReportsPage() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async (from = '', to = '') => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/admin/reports${query}`);
      setReport(data);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load sales and inventory reports.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports('', '');
  }, [loadReports]);

  const handleApplyFilter = (e) => {
    e.preventDefault();
    loadReports(fromDate, toDate);
  };

  const productColumns = [
    { key: 'product_name', label: 'Product', sortable: true, cellClassName: 'font-medium' },
    { key: 'sku', label: 'SKU', sortable: true },
    { key: 'units_sold', label: 'Units Sold', sortable: true, cellClassName: 'tabular-nums' },
    {
      key: 'gross_revenue_paise',
      label: 'Gross Line Revenue',
      sortable: true,
      cellClassName: 'tabular-nums font-semibold',
      render: (row) => formatPaiseToINR(row.gross_revenue_paise),
    },
  ];

  if (loading) return <LoadingState message="Calculating real database reports..." />;

  const sales = report?.sales || {};
  const inv = report?.inventory || {};
  const statusEntries = Object.entries(sales.orderStatusBreakdown || {});

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-aura-border bg-aura-warm-white p-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-semibold text-aura-charcoal">Genuine Database Analytics Only</p>
          <p className="text-xs text-aura-muted">
            All metrics aggregate verified PostgreSQL orders, line items, and inventory balances.
          </p>
        </div>

        <form onSubmit={handleApplyFilter} className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-aura-muted">
            From
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="mt-1 block min-h-[38px] rounded-lg border border-aura-border bg-aura-cream/40 px-2.5 text-xs text-aura-charcoal"
            />
          </label>
          <label className="text-xs text-aura-muted">
            To
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 block min-h-[38px] rounded-lg border border-aura-border bg-aura-cream/40 px-2.5 text-xs text-aura-charcoal"
            />
          </label>
          <Button type="submit" size="sm">
            Apply Range
          </Button>
          {(fromDate || toDate) ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setFromDate('');
                setToDate('');
                loadReports('', '');
              }}
            >
              Clear
            </Button>
          ) : null}
        </form>
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Verified Paid Sales
            </span>
            <IndianRupee className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {sales.verifiedPaidSalesPaise !== null && sales.verifiedPaidSalesPaise !== undefined
              ? formatPaiseToINR(sales.verifiedPaidSalesPaise)
              : 'No sales data yet'}
          </p>
          <p className="mt-1 text-xs text-aura-muted">
            {sales.paidOrdersCount || 0} paid non-cancelled orders
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Average Paid Order
            </span>
            <BarChart3 className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {sales.averagePaidOrderValuePaise !== null &&
            sales.averagePaidOrderValuePaise !== undefined
              ? formatPaiseToINR(sales.averagePaidOrderValuePaise)
              : '—'}
          </p>
          <p className="mt-1 text-xs text-aura-muted">
            Total discounts: {sales.totalDiscountPaise !== null && sales.totalDiscountPaise !== undefined ? formatPaiseToINR(sales.totalDiscountPaise) : '—'}
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Total Orders
            </span>
            <ShoppingBag className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {sales.totalOrders || 0}
          </p>
          <p className="mt-1 text-xs text-aura-muted">Across selected date range</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Inventory Available
            </span>
            <Boxes className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {inv.totalAvailable || 0} units
          </p>
          <p className="mt-1 text-xs text-aura-muted">
            {inv.trackedSkus || 0} SKUs · {inv.lowStockCount || 0} low · {inv.outOfStockCount || 0} out
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Order Status Breakdown"
          subtitle="Counts derived from live order records"
        />
        {statusEntries.length === 0 ? (
          <p className="py-4 text-center text-sm text-aura-muted">No orders recorded yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {statusEntries.map(([st, count]) => (
              <div
                key={st}
                className="flex items-center gap-2 rounded-lg border border-aura-border bg-aura-cream/40 px-3 py-2 text-xs"
              >
                <Badge status={st}>{st.replace('_', ' ')}</Badge>
                <span className="font-semibold tabular-nums text-aura-charcoal">{count}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="space-y-3">
        <h2 className="font-serif text-lg font-semibold text-aura-charcoal">Product Performance</h2>
        <DataTable
          columns={productColumns}
          rows={report?.productPerformance || []}
          searchPlaceholder="Search product performance by name or SKU..."
          searchKeys={['product_name', 'sku']}
          getRowKey={(row) => `${row.product_id || row.sku}-${row.product_name}`}
          emptyTitle="No product sales recorded yet"
          emptyDescription="Product sales rankings will appear here once real orders exist."
        />
      </div>
    </div>
  );
}
