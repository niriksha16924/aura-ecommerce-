import { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, Boxes, PlusCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError } from '../lib/audit';
import { formatDateTime } from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, selectClassName, textareaClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';

export function InventoryPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('inventory.write');

  const [tab, setTab] = useState('stock');
  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  const [allTargets, setAllTargets] = useState([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Adjust Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [adjForm, setAdjForm] = useState({
    targetKey: '',
    movement_type: 'restock',
    quantity_delta: '',
    reason: '',
    low_stock_threshold: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invRes, movRes, prodRes, varRes] = await Promise.all([
        supabase
          .from('inventory')
          .select(`
            *,
            product:products(id, name, sku, has_variants),
            variant:product_variants(id, title, sku)
          `)
          .order('updated_at', { ascending: false }),
        supabase
          .from('inventory_movements')
          .select(`
            *,
            actor:profiles(email),
            inventory:inventory(product:products(name, sku), variant:product_variants(title, sku))
          `)
          .order('created_at', { ascending: false })
          .limit(200),
        supabase.from('products').select('id, name, sku, has_variants').order('name'),
        supabase.from('product_variants').select('id, product_id, title, sku').order('title'),
      ]);
      if (invRes.error) throw invRes.error;
      if (movRes.error) throw movRes.error;

      setItems(invRes.data || []);
      setMovements(movRes.data || []);

      // Build selectable stock targets (variants for variant products, otherwise product itself)
      const variantsByProd = new Map();
      for (const v of varRes.data || []) {
        const list = variantsByProd.get(v.product_id) || [];
        list.push(v);
        variantsByProd.set(v.product_id, list);
      }
      const targets = [];
      for (const p of prodRes.data || []) {
        const pVars = variantsByProd.get(p.id) || [];
        if (pVars.length > 0) {
          for (const v of pVars) {
            targets.push({
              key: `${p.id}::${v.id}`,
              product_id: p.id,
              variant_id: v.id,
              label: `${p.name} — ${v.title} (${v.sku})`,
            });
          }
        } else {
          targets.push({
            key: `${p.id}::`,
            product_id: p.id,
            variant_id: null,
            label: `${p.name} (${p.sku})`,
          });
        }
      }
      setAllTargets(targets);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load inventory.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const openAdjustForTarget = (targetKey = '') => {
    setAdjForm({
      targetKey: targetKey || allTargets[0]?.key || '',
      movement_type: 'restock',
      quantity_delta: '',
      reason: '',
      low_stock_threshold: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!adjForm.targetKey) {
      setFormError('Select a product or variant.');
      return;
    }
    const [productId, variantIdRaw] = adjForm.targetKey.split('::');
    const variantId = variantIdRaw || null;

    const delta = adjForm.quantity_delta === '' ? 0 : parseInt(adjForm.quantity_delta, 10);
    const threshold =
      adjForm.low_stock_threshold === '' ? null : parseInt(adjForm.low_stock_threshold, 10);

    if (Number.isNaN(delta) || (delta === 0 && threshold === null)) {
      setFormError('Enter a non-zero quantity change or update the low-stock threshold.');
      return;
    }
    if (!adjForm.reason.trim()) {
      setFormError('A mandatory reason is required for every inventory adjustment.');
      return;
    }

    setSaving(true);
    try {
      const { error: rpcErr } = await supabase.rpc('adjust_inventory_stock', {
        p_product_id: productId,
        p_variant_id: variantId,
        p_quantity_delta: delta,
        p_movement_type: adjForm.movement_type,
        p_reason: adjForm.reason.trim(),
        p_low_stock_threshold: threshold,
      });
      if (rpcErr) throw rpcErr;

      setSuccess('Stock balance and movement ledger updated atomically.');
      setModalOpen(false);
      await loadInventory();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Stock adjustment rejected.'));
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = lowStockOnly
    ? items.filter((i) => Number(i.available_qty) <= Number(i.low_stock_threshold))
    : items;

  const stockColumns = [
    {
      key: 'product',
      label: 'Product / Variant',
      render: (row) => (
        <div>
          <p className="font-medium text-aura-charcoal">
            {row.product?.name}
            {row.variant?.title ? ` — ${row.variant.title}` : ''}
          </p>
          <p className="text-xs text-aura-muted">SKU: {row.variant?.sku || row.product?.sku}</p>
        </div>
      ),
    },
    { key: 'on_hand_qty', label: 'On Hand', sortable: true, cellClassName: 'tabular-nums font-medium' },
    { key: 'reserved_qty', label: 'Reserved', sortable: true, cellClassName: 'tabular-nums text-aura-muted' },
    { key: 'available_qty', label: 'Available', sortable: true, cellClassName: 'tabular-nums font-semibold' },
    { key: 'low_stock_threshold', label: 'Low Threshold', cellClassName: 'tabular-nums' },
    {
      key: 'status',
      label: 'State',
      render: (row) => {
        if (row.available_qty <= 0) return <Badge variant="error">Out of Stock</Badge>;
        if (row.available_qty <= row.low_stock_threshold) return <Badge variant="warning">Low Stock</Badge>;
        return <Badge variant="success">Healthy</Badge>;
      },
    },
    {
      key: 'actions',
      label: 'Adjust',
      render: (row) =>
        canWrite ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => openAdjustForTarget(`${row.product_id}::${row.variant_id || ''}`)}
          >
            <ArrowUpDown className="inline h-3.5 w-3.5" /> Adjust Stock
          </Button>
        ) : null,
    },
  ];

  const movementColumns = [
    {
      key: 'created_at',
      label: 'Timestamp',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.created_at)}</span>,
    },
    {
      key: 'item',
      label: 'Item',
      render: (row) => (
        <div>
          <p className="font-medium text-aura-charcoal">
            {row.inventory?.product?.name}
            {row.inventory?.variant?.title ? ` — ${row.inventory.variant.title}` : ''}
          </p>
          <p className="text-xs text-aura-muted">
            {row.inventory?.variant?.sku || row.inventory?.product?.sku}
          </p>
        </div>
      ),
    },
    {
      key: 'movement_type',
      label: 'Type',
      render: (row) => <Badge variant="neutral">{row.movement_type.replace('_', ' ')}</Badge>,
    },
    {
      key: 'quantity_delta',
      label: 'Delta',
      cellClassName: 'tabular-nums font-semibold',
      render: (row) => (
        <span className={row.quantity_delta > 0 ? 'text-aura-success' : 'text-aura-error'}>
          {row.quantity_delta > 0 ? `+${row.quantity_delta}` : row.quantity_delta}
        </span>
      ),
    },
    {
      key: 'balance_after',
      label: 'Balance',
      cellClassName: 'tabular-nums',
      render: (row) => `${row.balance_before} → ${row.balance_after}`,
    },
    { key: 'reason', label: 'Reason' },
    {
      key: 'actor',
      label: 'Actor',
      render: (row) => <span className="text-xs text-aura-muted">{row.actor?.email || 'System'}</span>,
    },
  ];

  if (loading) return <LoadingState message="Loading inventory and movement ledger..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === 'stock' ? 'primary' : 'secondary'}
            onClick={() => setTab('stock')}
          >
            Stock Levels ({items.length})
          </Button>
          <Button
            size="sm"
            variant={tab === 'ledger' ? 'primary' : 'secondary'}
            onClick={() => setTab('ledger')}
          >
            Movement Ledger ({movements.length})
          </Button>
        </div>
        {canWrite ? (
          <Button onClick={() => openAdjustForTarget('')} disabled={allTargets.length === 0}>
            <PlusCircle className="inline h-4 w-4" /> Record Stock Adjustment
          </Button>
        ) : null}
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {tab === 'stock' ? (
        <DataTable
          columns={stockColumns}
          rows={filteredItems}
          searchPlaceholder="Search inventory by product or SKU..."
          searchKeys={[(r) => r.product?.name, (r) => r.product?.sku, (r) => r.variant?.sku]}
          filtersSlot={
            <label className="flex items-center gap-2 rounded-lg border border-aura-border bg-aura-warm-white px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                className="h-4 w-4 accent-aura-burgundy"
              />
              Low-stock / out-of-stock only
            </label>
          }
          emptyTitle="No inventory records yet"
          emptyDescription="Create a product first, then record initial stock using the transaction-safe stock adjustment tool."
          emptyAction={
            canWrite && allTargets.length > 0 ? (
              <Button onClick={() => openAdjustForTarget('')}>
                <Boxes className="inline h-4 w-4" /> Set Initial Stock
              </Button>
            ) : null
          }
        />
      ) : (
        <DataTable
          columns={movementColumns}
          rows={movements}
          searchPlaceholder="Search movements by product, SKU, or reason..."
          searchKeys={[
            'reason',
            (r) => r.inventory?.product?.name,
            (r) => r.inventory?.product?.sku,
            (r) => r.inventory?.variant?.sku,
          ]}
          emptyTitle="No inventory movements recorded yet"
          emptyDescription="Every stock adjustment writes an immutable ledger entry here."
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Transaction-Safe Stock Adjustment"
        subtitle="Updates inventory balance and movement ledger atomically via PostgreSQL RPC."
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <ErrorAlert message={formError} />

          <FormField label="Product / Variant" htmlFor="inv-target" required>
            <select
              id="inv-target"
              value={adjForm.targetKey}
              onChange={(e) => setAdjForm((f) => ({ ...f, targetKey: e.target.value }))}
              className={selectClassName}
            >
              <option value="">Select item...</option>
              {allTargets.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Movement Type" htmlFor="inv-type" required>
              <select
                id="inv-type"
                value={adjForm.movement_type}
                onChange={(e) => setAdjForm((f) => ({ ...f, movement_type: e.target.value }))}
                className={selectClassName}
              >
                <option value="initial">Initial Stock</option>
                <option value="restock">Restock</option>
                <option value="adjustment">Manual Adjustment</option>
                <option value="damage">Damage / Write-off</option>
                <option value="return_restock">Return Restock</option>
              </select>
            </FormField>

            <FormField
              label="Quantity Delta (+ or -)"
              htmlFor="inv-delta"
              hint="Use positive to add stock, negative (e.g. -2) to deduct."
            >
              <input
                id="inv-delta"
                type="number"
                value={adjForm.quantity_delta}
                onChange={(e) => setAdjForm((f) => ({ ...f, quantity_delta: e.target.value }))}
                placeholder="e.g. 25 or -3"
                className={inputClassName}
              />
            </FormField>
          </div>

          <FormField
            label="Low-Stock Threshold (Optional)"
            htmlFor="inv-thresh"
            hint="Leave blank to keep existing threshold"
          >
            <input
              id="inv-thresh"
              type="number"
              min="0"
              value={adjForm.low_stock_threshold}
              onChange={(e) => setAdjForm((f) => ({ ...f, low_stock_threshold: e.target.value }))}
              placeholder="Default 5"
              className={inputClassName}
            />
          </FormField>

          <FormField label="Mandatory Reason" htmlFor="inv-reason" required>
            <textarea
              id="inv-reason"
              rows={2}
              value={adjForm.reason}
              onChange={(e) => setAdjForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="e.g. Received ceramic vase batch #01 from studio"
              className={textareaClassName}
            />
          </FormField>

          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Apply Stock Adjustment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
