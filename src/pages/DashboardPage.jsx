import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  IndianRupee,
  Package,
  ShoppingBag,
  Tag,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError } from '../lib/audit';
import { formatDateTime, formatPaiseToINR } from '../lib/formatters';
import { Card, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { ErrorAlert, LoadingState } from '../components/ui/StateViews';

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    totalProducts: 0,
    activeProducts: 0,
    totalOrders: 0,
    awaitingActionOrders: 0,
    paidSalesPaise: null,
    paidOrdersCount: 0,
    totalCustomers: 0,
    activeCoupons: 0,
    lowStockItems: [],
    recentOrders: [],
    recentMovements: [],
    recentLogs: [],
    taxRegistrationStatus: 'pending',
    shippingConfigured: false,
  });

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      setLoading(true);
      setError('');
      try {
        const [
          productsRes,
          activeProductsRes,
          ordersRes,
          awaitingRes,
          paidOrdersRes,
          customersRes,
          couponsRes,
          inventoryRes,
          recentOrdersRes,
          recentMovementsRes,
          recentLogsRes,
          storeRes,
          shippingRes,
        ] = await Promise.all([
          supabase.from('products').select('id', { count: 'exact', head: true }),
          supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'active'),
          supabase.from('orders').select('id', { count: 'exact', head: true }),
          supabase
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .in('order_status', ['pending', 'confirmed', 'processing', 'return_requested']),
          supabase
            .from('orders')
            .select('grand_total_paise')
            .eq('payment_status', 'paid')
            .neq('order_status', 'cancelled'),
          supabase.from('customers').select('id', { count: 'exact', head: true }),
          supabase.from('coupons').select('id', { count: 'exact', head: true }).eq('is_active', true),
          supabase
            .from('inventory')
            .select(
              'id, on_hand_qty, available_qty, low_stock_threshold, product:products(name, sku), variant:product_variants(title, sku)'
            )
            .order('available_qty', { ascending: true })
            .limit(50),
          supabase
            .from('orders')
            .select('id, order_number, customer_name_snapshot, order_status, payment_status, grand_total_paise, placed_at')
            .order('placed_at', { ascending: false })
            .limit(5),
          supabase
            .from('inventory_movements')
            .select('id, movement_type, quantity_delta, balance_after, reason, created_at, inventory:inventory(product:products(name), variant:product_variants(title))')
            .order('created_at', { ascending: false })
            .limit(5),
          supabase
            .from('activity_logs')
            .select('id, actor_email, action, entity_type, created_at')
            .order('created_at', { ascending: false })
            .limit(6),
          supabase.from('store_settings').select('tax_registration_status').eq('singleton_key', 'default').maybeSingle(),
          supabase.from('shipping_settings').select('fixed_fee_paise, is_active').eq('singleton_key', 'default').maybeSingle(),
        ]);

        const firstErr = [
          productsRes.error,
          ordersRes.error,
          customersRes.error,
          couponsRes.error,
          inventoryRes.error,
        ].find(Boolean);
        if (firstErr) throw firstErr;

        const paidRows = paidOrdersRes.data || [];
        const paidSum =
          paidRows.length > 0
            ? paidRows.reduce((acc, row) => acc + Number(row.grand_total_paise || 0), 0)
            : null;

        const lowStock = (inventoryRes.data || []).filter(
          (row) => Number(row.available_qty) <= Number(row.low_stock_threshold)
        );

        if (!active) return;
        setStats({
          totalProducts: productsRes.count || 0,
          activeProducts: activeProductsRes.count || 0,
          totalOrders: ordersRes.count || 0,
          awaitingActionOrders: awaitingRes.count || 0,
          paidSalesPaise: paidSum,
          paidOrdersCount: paidRows.length,
          totalCustomers: customersRes.count || 0,
          activeCoupons: couponsRes.count || 0,
          lowStockItems: lowStock.slice(0, 6),
          recentOrders: recentOrdersRes.data || [],
          recentMovements: recentMovementsRes.data || [],
          recentLogs: recentLogsRes.data || [],
          taxRegistrationStatus: storeRes.data?.tax_registration_status || 'pending',
          shippingConfigured: Boolean(shippingRes.data?.is_active && shippingRes.data?.fixed_fee_paise !== null),
        });
      } catch (err) {
        if (active) setError(formatSupabaseError(err, 'Failed to load dashboard metrics.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState message="Loading live AURA database metrics..." />;

  return (
    <div className="space-y-6">
      <ErrorAlert message={error} onDismiss={() => setError('')} />

      {/* Operational Readiness Notices */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-aura-border bg-aura-warm-white px-4 py-3 text-sm">
          <div>
            <p className="font-medium text-aura-charcoal">GST Registration Status</p>
            <p className="text-xs text-aura-muted">
              Tax rules remain pending until business GST confirmation.
            </p>
          </div>
          <Badge status={stats.taxRegistrationStatus}>{stats.taxRegistrationStatus}</Badge>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-aura-border bg-aura-warm-white px-4 py-3 text-sm">
          <div>
            <p className="font-medium text-aura-charcoal">Fixed Shipping Configuration</p>
            <p className="text-xs text-aura-muted">
              {stats.shippingConfigured
                ? 'Configured in Store & Shipping settings.'
                : 'Shipping fee & courier provider awaiting confirmation.'}
            </p>
          </div>
          <Badge variant={stats.shippingConfigured ? 'success' : 'warning'}>
            {stats.shippingConfigured ? 'Configured' : 'Unconfigured'}
          </Badge>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Verified Paid Sales
            </span>
            <IndianRupee className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {stats.paidSalesPaise !== null ? formatPaiseToINR(stats.paidSalesPaise) : 'No sales data yet'}
          </p>
          <p className="mt-1 text-xs text-aura-muted">
            {stats.paidOrdersCount} paid non-cancelled {stats.paidOrdersCount === 1 ? 'order' : 'orders'}
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Orders
            </span>
            <ShoppingBag className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {stats.totalOrders}
          </p>
          <p className="mt-1 text-xs text-aura-muted">
            {stats.awaitingActionOrders} awaiting action
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Catalogue Products
            </span>
            <Package className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {stats.totalProducts}
          </p>
          <p className="mt-1 text-xs text-aura-muted">
            {stats.activeProducts} active & published
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
              Customers & Coupons
            </span>
            <Users className="h-4 w-4 text-aura-burgundy" />
          </div>
          <p className="mt-2 font-serif text-2xl font-semibold text-aura-charcoal tabular-nums">
            {stats.totalCustomers}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-aura-muted">
            <Tag className="h-3.5 w-3.5" /> {stats.activeCoupons} active coupons
          </p>
        </Card>
      </div>

      {/* Operational Lists */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Low-Stock Alerts"
            subtitle="Items at or below their configured threshold"
            action={
              <Link to="/inventory" className="text-xs font-semibold text-aura-burgundy hover:underline">
                Manage inventory →
              </Link>
            }
          />
          {stats.lowStockItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-aura-muted">
              No low-stock items recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-aura-border text-sm">
              {stats.lowStockItems.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-aura-charcoal">
                      {item.product?.name}
                      {item.variant?.title ? ` — ${item.variant.title}` : ''}
                    </p>
                    <p className="text-xs text-aura-muted">
                      SKU: {item.variant?.sku || item.product?.sku} · Threshold: {item.low_stock_threshold}
                    </p>
                  </div>
                  <Badge variant={item.available_qty === 0 ? 'error' : 'warning'}>
                    <AlertTriangle className="h-3 w-3" /> {item.available_qty} left
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent Orders"
            subtitle="Live order records (read-only until storefront checkout)"
            action={
              <Link to="/orders" className="text-xs font-semibold text-aura-burgundy hover:underline">
                View orders →
              </Link>
            }
          />
          {stats.recentOrders.length === 0 ? (
            <p className="py-6 text-center text-sm text-aura-muted">
              No orders in the database yet.
            </p>
          ) : (
            <ul className="divide-y divide-aura-border text-sm">
              {stats.recentOrders.map((ord) => (
                <li key={ord.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-aura-charcoal">{ord.order_number}</p>
                    <p className="text-xs text-aura-muted">
                      {ord.customer_name_snapshot} · {formatDateTime(ord.placed_at)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatPaiseToINR(ord.grand_total_paise)}</p>
                    <Badge status={ord.order_status}>{ord.order_status.replace('_', ' ')}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent Inventory Movements"
            subtitle="Latest stock ledger entries"
            action={
              <Link to="/inventory" className="text-xs font-semibold text-aura-burgundy hover:underline">
                View ledger →
              </Link>
            }
          />
          {stats.recentMovements.length === 0 ? (
            <p className="py-6 text-center text-sm text-aura-muted">
              No inventory movements recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-aura-border text-sm">
              {stats.recentMovements.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-aura-charcoal">
                      {m.inventory?.product?.name || 'Item'}
                      {m.inventory?.variant?.title ? ` (${m.inventory.variant.title})` : ''}
                    </p>
                    <p className="text-xs text-aura-muted">{m.reason}</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`font-semibold tabular-nums ${
                        m.quantity_delta > 0 ? 'text-aura-success' : 'text-aura-error'
                      }`}
                    >
                      {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </span>
                    <p className="text-xs text-aura-muted tabular-nums">Bal: {m.balance_after}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent Admin Activity"
            subtitle="Append-only audit trail"
            action={
              <Link to="/logs" className="text-xs font-semibold text-aura-burgundy hover:underline">
                Full audit log →
              </Link>
            }
          />
          {stats.recentLogs.length === 0 ? (
            <p className="py-6 text-center text-sm text-aura-muted">
              No admin activity logged yet.
            </p>
          ) : (
            <ul className="divide-y divide-aura-border text-sm">
              {stats.recentLogs.map((log) => (
                <li key={log.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-aura-charcoal">{log.action}</p>
                    <p className="text-xs text-aura-muted">
                      {log.actor_email || 'System'} · {log.entity_type}
                    </p>
                  </div>
                  <span className="text-xs text-aura-muted">{formatDateTime(log.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
