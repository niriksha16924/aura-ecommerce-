import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Tag } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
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

const EMPTY_COUPON = {
  id: null,
  code: '',
  description: '',
  discount_type: 'percentage',
  discount_value: '',
  max_discount_rupees: '',
  min_order_rupees: '0',
  starts_at: '',
  ends_at: '',
  usage_limit_total: '',
  usage_limit_per_customer: '',
  is_active: false,
};

export function CouponsPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission('coupons.write');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false });
      if (err) throw err;
      setRows(data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load coupons.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    const code = form.code.trim().toUpperCase();
    if (code.length < 3) {
      setFormError('Coupon code must be at least 3 characters.');
      return;
    }

    let discountValue;
    if (form.discount_type === 'percentage') {
      discountValue = parseInt(form.discount_value, 10);
      if (Number.isNaN(discountValue) || discountValue <= 0 || discountValue > 100) {
        setFormError('Percentage discount must be an integer between 1 and 100.');
        return;
      }
    } else {
      discountValue = parseRupeesToPaise(form.discount_value);
      if (Number.isNaN(discountValue) || discountValue <= 0) {
        setFormError('Fixed discount amount must be a positive INR value.');
        return;
      }
    }

    const minOrderPaise = parseRupeesToPaise(form.min_order_rupees || '0');
    const maxDiscountPaise = form.max_discount_rupees
      ? parseRupeesToPaise(form.max_discount_rupees)
      : null;

    if (Number.isNaN(minOrderPaise) || (maxDiscountPaise !== null && Number.isNaN(maxDiscountPaise))) {
      setFormError('Enter valid non-negative INR values for order/discount caps.');
      return;
    }
    if (form.starts_at && form.ends_at && new Date(form.ends_at) < new Date(form.starts_at)) {
      setFormError('End date/time must be after start date/time.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code,
        description: form.description.trim() || null,
        discount_type: form.discount_type,
        discount_value: discountValue,
        max_discount_paise: maxDiscountPaise,
        min_order_paise: minOrderPaise,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        usage_limit_total: form.usage_limit_total ? parseInt(form.usage_limit_total, 10) : null,
        usage_limit_per_customer: form.usage_limit_per_customer
          ? parseInt(form.usage_limit_per_customer, 10)
          : null,
        is_active: Boolean(form.is_active),
      };

      if (form.id) {
        const { error: err } = await supabase.from('coupons').update(payload).eq('id', form.id);
        if (err) throw err;
        await logAdminActivity('coupon.update', 'coupons', form.id, { code });
        setSuccess(`Coupon ${code} updated.`);
      } else {
        const { data, error: err } = await supabase
          .from('coupons')
          .insert({ ...payload, created_by: user?.id || null })
          .select('id')
          .single();
        if (err) throw err;
        await logAdminActivity('coupon.create', 'coupons', data?.id, { code });
        setSuccess(`Coupon ${code} created.`);
      }
      setModalOpen(false);
      await loadCoupons();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to save coupon.'));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'code', label: 'Code', sortable: true, cellClassName: 'font-semibold tracking-wide' },
    {
      key: 'discount',
      label: 'Discount',
      render: (row) =>
        row.discount_type === 'percentage'
          ? `${row.discount_value}%`
          : formatPaiseToINR(row.discount_value),
    },
    {
      key: 'min_order_paise',
      label: 'Min Order',
      cellClassName: 'tabular-nums',
      render: (row) => formatPaiseToINR(row.min_order_paise),
    },
    {
      key: 'usage_count',
      label: 'Usage',
      cellClassName: 'tabular-nums text-xs',
      render: (row) => `${row.usage_count} / ${row.usage_limit_total ?? '∞'}`,
    },
    {
      key: 'ends_at',
      label: 'Schedule',
      render: (row) => (
        <span className="text-xs text-aura-muted">
          {row.ends_at ? `Ends ${formatDateTime(row.ends_at)}` : 'No expiry set'}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (row) => <Badge status={row.is_active ? 'active' : 'inactive'}>{row.is_active ? 'Active' : 'Inactive'}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) =>
        canWrite ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setForm({
                id: row.id,
                code: row.code,
                description: row.description || '',
                discount_type: row.discount_type,
                discount_value:
                  row.discount_type === 'percentage'
                    ? String(row.discount_value)
                    : paiseToRupeeInput(row.discount_value),
                max_discount_rupees: paiseToRupeeInput(row.max_discount_paise),
                min_order_rupees: paiseToRupeeInput(row.min_order_paise),
                starts_at: row.starts_at ? row.starts_at.slice(0, 16) : '',
                ends_at: row.ends_at ? row.ends_at.slice(0, 16) : '',
                usage_limit_total: row.usage_limit_total ?? '',
                usage_limit_per_customer: row.usage_limit_per_customer ?? '',
                is_active: row.is_active,
              });
              setFormError('');
              setModalOpen(true);
            }}
          >
            <Edit2 className="inline h-3.5 w-3.5" /> Edit
          </Button>
        ) : null,
    },
  ];

  if (loading) return <LoadingState message="Loading coupons..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-aura-muted">
          Configure discount coupons. Coupon stacking rules remain to be decided before checkout.
        </p>
        {canWrite ? (
          <Button
            onClick={() => {
              setForm(EMPTY_COUPON);
              setFormError('');
              setModalOpen(true);
            }}
          >
            <Plus className="inline h-4 w-4" /> New Coupon
          </Button>
        ) : null}
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <DataTable
        columns={columns}
        rows={rows}
        searchPlaceholder="Search coupons by code or description..."
        searchKeys={['code', 'description']}
        emptyTitle="No coupons created yet"
        emptyDescription="Create promotional codes when approved for launch."
        emptyAction={
          canWrite ? (
            <Button
              onClick={() => {
                setForm(EMPTY_COUPON);
                setFormError('');
                setModalOpen(true);
              }}
            >
              <Tag className="inline h-4 w-4" /> Create Coupon
            </Button>
          ) : null
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Coupon' : 'Create Coupon'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorAlert message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Coupon Code" htmlFor="cpn-code" required>
              <input
                id="cpn-code"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="WELCOME10"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Discount Type" htmlFor="cpn-type" required>
              <select
                id="cpn-type"
                value={form.discount_type}
                onChange={(e) => setForm((f) => ({ ...f, discount_type: e.target.value }))}
                className={selectClassName}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (INR)</option>
              </select>
            </FormField>
            <FormField
              label={form.discount_type === 'percentage' ? 'Discount (%)' : 'Discount (INR)'}
              htmlFor="cpn-val"
              required
            >
              <input
                id="cpn-val"
                value={form.discount_value}
                onChange={(e) => setForm((f) => ({ ...f, discount_value: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Max Discount Cap (INR)" htmlFor="cpn-max">
              <input
                id="cpn-max"
                value={form.max_discount_rupees}
                onChange={(e) => setForm((f) => ({ ...f, max_discount_rupees: e.target.value }))}
                placeholder="Optional"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Minimum Order Value (INR)" htmlFor="cpn-min">
              <input
                id="cpn-min"
                value={form.min_order_rupees}
                onChange={(e) => setForm((f) => ({ ...f, min_order_rupees: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Total Usage Limit" htmlFor="cpn-lim-total">
              <input
                id="cpn-lim-total"
                type="number"
                min="1"
                value={form.usage_limit_total}
                onChange={(e) => setForm((f) => ({ ...f, usage_limit_total: e.target.value }))}
                placeholder="Unlimited"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Starts At" htmlFor="cpn-start">
              <input
                id="cpn-start"
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Ends At" htmlFor="cpn-end">
              <input
                id="cpn-end"
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="cpn-desc">
            <textarea
              id="cpn-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className={textareaClassName}
            />
          </FormField>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="h-4 w-4 accent-aura-burgundy"
            />
            Active coupon
          </label>
          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Coupon
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
