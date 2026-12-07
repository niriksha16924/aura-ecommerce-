import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Plus, ReceiptIndianRupee } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import { formatBpsToPercent, formatDateOnly } from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, selectClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';

export function TaxPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('tax.write');

  const [storeSettings, setStoreSettings] = useState(null);
  const [categories, setCategories] = useState([]);
  const [rates, setRates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [catModal, setCatModal] = useState(false);
  const [catForm, setCatForm] = useState({ code: '', name: '', hsn_sac_code: '', description: '' });

  const [rateModal, setRateModal] = useState(false);
  const [rateForm, setRateForm] = useState({
    tax_category_id: '',
    jurisdiction: 'IN',
    cgst_pct: '',
    sgst_pct: '',
    igst_pct: '',
    effective_from: '',
    effective_to: '',
    is_confirmed: false,
    is_active: false,
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadTax = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [storeRes, catRes, rateRes] = await Promise.all([
        supabase
          .from('store_settings')
          .select('tax_registration_status, gstin, gst_registered_at, tax_notes')
          .eq('singleton_key', 'default')
          .maybeSingle(),
        supabase.from('tax_categories').select('*').order('name'),
        supabase
          .from('tax_rates')
          .select('*, category:tax_categories(name, code)')
          .order('effective_from', { ascending: false }),
      ]);
      if (catRes.error) throw catRes.error;
      if (rateRes.error) throw rateRes.error;
      setStoreSettings(storeRes.data);
      setCategories(catRes.data || []);
      setRates(rateRes.data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load tax configuration.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTax();
  }, [loadTax]);

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setFormError('');
    const code = catForm.code.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!code || !catForm.name.trim()) {
      setFormError('Tax category code and name are required.');
      return;
    }
    setSaving(true);
    try {
      const { data, error: err } = await supabase
        .from('tax_categories')
        .insert({
          code,
          name: catForm.name.trim(),
          hsn_sac_code: catForm.hsn_sac_code.trim() || null,
          description: catForm.description.trim() || null,
        })
        .select('id')
        .single();
      if (err) throw err;
      await logAdminActivity('tax_category.create', 'tax_categories', data?.id, { code });
      setSuccess(`Tax category "${catForm.name}" created.`);
      setCatModal(false);
      await loadTax();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to create tax category.'));
    } finally {
      setSaving(false);
    }
  };

  const toBps = (pctStr) => {
    if (!pctStr || !pctStr.trim()) return null;
    const num = Number(pctStr);
    if (Number.isNaN(num) || num < 0) return NaN;
    return Math.round(num * 100);
  };

  const handleSaveRate = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!rateForm.tax_category_id || !rateForm.effective_from) {
      setFormError('Tax category and effective start date are required.');
      return;
    }
    const cgstBps = toBps(rateForm.cgst_pct);
    const sgstBps = toBps(rateForm.sgst_pct);
    const igstBps = toBps(rateForm.igst_pct);
    if ([cgstBps, sgstBps, igstBps].some((v) => Number.isNaN(v))) {
      setFormError('Enter valid numeric percentages for CGST, SGST, and IGST.');
      return;
    }

    setSaving(true);
    try {
      const { data, error: err } = await supabase
        .from('tax_rates')
        .insert({
          tax_category_id: rateForm.tax_category_id,
          jurisdiction: rateForm.jurisdiction.trim() || 'IN',
          cgst_bps: cgstBps,
          sgst_bps: sgstBps,
          igst_bps: igstBps,
          effective_from: rateForm.effective_from,
          effective_to: rateForm.effective_to || null,
          is_confirmed: Boolean(rateForm.is_confirmed),
          is_active: Boolean(rateForm.is_active),
          notes: rateForm.notes.trim() || null,
        })
        .select('id')
        .single();
      if (err) throw err;
      await logAdminActivity('tax_rate.create', 'tax_rates', data?.id, {
        is_confirmed: rateForm.is_confirmed,
      });
      setSuccess('Tax rate configuration saved.');
      setRateModal(false);
      await loadTax();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to save tax rate.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading GST & tax settings..." />;

  const status = storeSettings?.tax_registration_status || 'pending';

  return (
    <div className="space-y-6">
      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <div className="flex items-start gap-3 rounded-xl border border-[#E8CF9F] bg-[#FBF3E4] p-4 text-sm text-aura-charcoal">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-aura-warning" />
        <div>
          <div className="flex items-center gap-2">
            <p className="font-semibold">GST Registration Status:</p>
            <Badge status={status}>{status}</Badge>
          </div>
          <p className="mt-1 text-xs text-aura-muted">
            {storeSettings?.tax_notes ||
              'GST registration is planned and unconfirmed. Verify tax categories, HSN/SAC codes, CGST/SGST/IGST splits, and invoice compliance with a qualified tax professional before activating live rates.'}
          </p>
          {storeSettings?.gstin ? (
            <p className="mt-1 text-xs font-semibold">GSTIN: {storeSettings.gstin}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Tax Categories"
            subtitle="Group products by HSN/SAC classification once confirmed"
            action={
              canWrite ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setCatForm({ code: '', name: '', hsn_sac_code: '', description: '' });
                    setFormError('');
                    setCatModal(true);
                  }}
                >
                  <Plus className="inline h-3.5 w-3.5" /> Add Category
                </Button>
              ) : null
            }
          />
          {categories.length === 0 ? (
            <p className="py-6 text-center text-sm text-aura-muted">
              No tax categories defined yet.
            </p>
          ) : (
            <ul className="divide-y divide-aura-border text-sm">
              {categories.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-aura-muted">
                      Code: {c.code} · HSN/SAC: {c.hsn_sac_code || 'Unset'}
                    </p>
                  </div>
                  <Badge status={c.is_active ? 'active' : 'inactive'}>
                    {c.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="CGST / SGST / IGST Rate Foundations"
            subtitle="Non-overlapping effective dates; keep unconfirmed until verified"
            action={
              canWrite ? (
                <Button
                  size="sm"
                  disabled={categories.length === 0}
                  onClick={() => {
                    setRateForm({
                      tax_category_id: categories[0]?.id || '',
                      jurisdiction: 'IN',
                      cgst_pct: '',
                      sgst_pct: '',
                      igst_pct: '',
                      effective_from: '',
                      effective_to: '',
                      is_confirmed: false,
                      is_active: false,
                      notes: '',
                    });
                    setFormError('');
                    setRateModal(true);
                  }}
                >
                  <Plus className="inline h-3.5 w-3.5" /> Add Rate Rule
                </Button>
              ) : null
            }
          />
          {rates.length === 0 ? (
            <div className="py-6 text-center text-sm text-aura-muted">
              <ReceiptIndianRupee className="mx-auto mb-2 h-6 w-6 text-aura-taupe" />
              No GST rates configured yet (intentionally blank until registration is finalized).
            </div>
          ) : (
            <ul className="divide-y divide-aura-border text-xs">
              {rates.map((r) => (
                <li key={r.id} className="space-y-1 py-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-aura-charcoal">
                      {r.category?.name} ({r.jurisdiction})
                    </span>
                    <div className="flex gap-1.5">
                      <Badge variant={r.is_confirmed ? 'success' : 'warning'}>
                        {r.is_confirmed ? 'Confirmed' : 'Pending'}
                      </Badge>
                      <Badge status={r.is_active ? 'active' : 'inactive'}>
                        {r.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                  </div>
                  <p className="tabular-nums text-aura-muted">
                    CGST: {formatBpsToPercent(r.cgst_bps)} · SGST: {formatBpsToPercent(r.sgst_bps)} · IGST:{' '}
                    {formatBpsToPercent(r.igst_bps)}
                  </p>
                  <p className="text-aura-muted">
                    Effective: {formatDateOnly(r.effective_from)} →{' '}
                    {r.effective_to ? formatDateOnly(r.effective_to) : 'Ongoing'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Modal open={catModal} onClose={() => setCatModal(false)} title="Create Tax Category">
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <ErrorAlert message={formError} />
          <FormField label="Category Name" htmlFor="tc-name" required>
            <input
              id="tc-name"
              value={catForm.name}
              onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Ceramic Home Decor"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Code" htmlFor="tc-code" required>
            <input
              id="tc-code"
              value={catForm.code}
              onChange={(e) => setCatForm((f) => ({ ...f, code: e.target.value }))}
              placeholder="e.g. ceramic_decor"
              className={inputClassName}
            />
          </FormField>
          <FormField label="HSN / SAC Code (Only if verified)" htmlFor="tc-hsn">
            <input
              id="tc-hsn"
              value={catForm.hsn_sac_code}
              onChange={(e) => setCatForm((f) => ({ ...f, hsn_sac_code: e.target.value }))}
              className={inputClassName}
            />
          </FormField>
          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setCatModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Tax Category
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={rateModal} onClose={() => setRateModal(false)} title="Add Tax Rate Configuration">
        <form onSubmit={handleSaveRate} className="space-y-4">
          <ErrorAlert message={formError} />
          <FormField label="Tax Category" htmlFor="tr-cat" required>
            <select
              id="tr-cat"
              value={rateForm.tax_category_id}
              onChange={(e) => setRateForm((f) => ({ ...f, tax_category_id: e.target.value }))}
              className={selectClassName}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="CGST (%)" htmlFor="tr-cgst">
              <input
                id="tr-cgst"
                value={rateForm.cgst_pct}
                onChange={(e) => setRateForm((f) => ({ ...f, cgst_pct: e.target.value }))}
                placeholder="Optional"
                className={inputClassName}
              />
            </FormField>
            <FormField label="SGST (%)" htmlFor="tr-sgst">
              <input
                id="tr-sgst"
                value={rateForm.sgst_pct}
                onChange={(e) => setRateForm((f) => ({ ...f, sgst_pct: e.target.value }))}
                placeholder="Optional"
                className={inputClassName}
              />
            </FormField>
            <FormField label="IGST (%)" htmlFor="tr-igst">
              <input
                id="tr-igst"
                value={rateForm.igst_pct}
                onChange={(e) => setRateForm((f) => ({ ...f, igst_pct: e.target.value }))}
                placeholder="Optional"
                className={inputClassName}
              />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Effective From" htmlFor="tr-from" required>
              <input
                id="tr-from"
                type="date"
                value={rateForm.effective_from}
                onChange={(e) => setRateForm((f) => ({ ...f, effective_from: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Effective To (Optional)" htmlFor="tr-to">
              <input
                id="tr-to"
                type="date"
                value={rateForm.effective_to}
                onChange={(e) => setRateForm((f) => ({ ...f, effective_to: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={rateForm.is_confirmed}
                onChange={(e) => setRateForm((f) => ({ ...f, is_confirmed: e.target.checked }))}
                className="h-4 w-4 accent-aura-burgundy"
              />
              Verified with tax advisor
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={rateForm.is_active}
                onChange={(e) => setRateForm((f) => ({ ...f, is_active: e.target.checked }))}
                className="h-4 w-4 accent-aura-burgundy"
              />
              Active rate
            </label>
          </div>
          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setRateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Rate
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
