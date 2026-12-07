import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import { paiseToRupeeInput, parseRupeesToPaise } from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { FormField, inputClassName, selectClassName, textareaClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';

export function SettingsPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('settings.write');

  const [store, setStore] = useState(null);
  const [shipping, setShipping] = useState(null);
  const [fixedFeeRupees, setFixedFeeRupees] = useState('');
  const [freeThresholdRupees, setFreeThresholdRupees] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sRes, shRes] = await Promise.all([
        supabase.from('store_settings').select('*').eq('singleton_key', 'default').single(),
        supabase.from('shipping_settings').select('*').eq('singleton_key', 'default').single(),
      ]);
      if (sRes.error) throw sRes.error;
      if (shRes.error) throw shRes.error;
      setStore(sRes.data);
      setShipping(shRes.data);
      setFixedFeeRupees(paiseToRupeeInput(shRes.data.fixed_fee_paise));
      setFreeThresholdRupees(paiseToRupeeInput(shRes.data.free_shipping_threshold_paise));
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load store and shipping settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const feePaise = fixedFeeRupees.trim() ? parseRupeesToPaise(fixedFeeRupees) : null;
    const threshPaise = freeThresholdRupees.trim() ? parseRupeesToPaise(freeThresholdRupees) : null;

    if (feePaise !== null && (Number.isNaN(feePaise) || feePaise < 0)) {
      setError('Fixed shipping fee must be a valid non-negative INR amount or left blank.');
      return;
    }
    if (threshPaise !== null && (Number.isNaN(threshPaise) || threshPaise < 0)) {
      setError('Free shipping threshold must be a valid non-negative INR amount or left blank.');
      return;
    }

    setSaving(true);
    try {
      const { error: sErr } = await supabase
        .from('store_settings')
        .update({
          store_name: store.store_name.trim() || 'AURA',
          tagline: store.tagline.trim() || 'Own the room quietly.',
          business_description: store.business_description?.trim() || null,
          business_address: store.business_address?.trim() || null,
          support_email: store.support_email?.trim() || null,
          support_phone: store.support_phone?.trim() || null,
          support_hours: store.support_hours?.trim() || null,
          tax_registration_status: store.tax_registration_status,
          gstin: store.gstin?.trim().toUpperCase() || null,
          shipping_policy_note: store.shipping_policy_note?.trim() || null,
          return_policy_note: store.return_policy_note?.trim() || null,
          privacy_policy_note: store.privacy_policy_note?.trim() || null,
          terms_note: store.terms_note?.trim() || null,
        })
        .eq('singleton_key', 'default');
      if (sErr) throw sErr;

      const { error: shErr } = await supabase
        .from('shipping_settings')
        .update({
          courier_provider: shipping.courier_provider?.trim() || null,
          fixed_fee_paise: feePaise,
          free_shipping_threshold_paise: threshPaise,
          is_active: Boolean(shipping.is_active && feePaise !== null),
          notes: shipping.notes?.trim() || null,
        })
        .eq('singleton_key', 'default');
      if (shErr) throw shErr;

      await logAdminActivity('settings.update', 'store_settings', 'default', {
        tagline: store.tagline,
        shipping_configured: feePaise !== null,
      });

      setSuccess('Store & shipping settings saved.');
      await loadSettings();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !store || !shipping) {
    return <LoadingState message="Loading store settings..." />;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <Card>
        <CardHeader
          title="Brand & Store Identity"
          subtitle="Defaults to AURA — Own the room quietly. Editable when approved by the owner."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Store Name" htmlFor="st-name" required>
            <input
              id="st-name"
              value={store.store_name}
              onChange={(e) => setStore((s) => ({ ...s, store_name: e.target.value }))}
              disabled={!canWrite}
              className={inputClassName}
            />
          </FormField>
          <FormField
            label="Brand Tagline"
            htmlFor="st-tag"
            hint='Default: "Own the room quietly." (Proposed alt: "Decor • Dream • Live Beautifully")'
          >
            <input
              id="st-tag"
              value={store.tagline}
              onChange={(e) => setStore((s) => ({ ...s, tagline: e.target.value }))}
              disabled={!canWrite}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Support Email (Leave blank until confirmed)" htmlFor="st-email">
            <input
              id="st-email"
              type="email"
              value={store.support_email || ''}
              onChange={(e) => setStore((s) => ({ ...s, support_email: e.target.value }))}
              disabled={!canWrite}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Support Phone (Leave blank until confirmed)" htmlFor="st-phone">
            <input
              id="st-phone"
              value={store.support_phone || ''}
              onChange={(e) => setStore((s) => ({ ...s, support_phone: e.target.value }))}
              disabled={!canWrite}
              className={inputClassName}
            />
          </FormField>
          <FormField label="GST Registration Status" htmlFor="st-gst-status">
            <select
              id="st-gst-status"
              value={store.tax_registration_status}
              onChange={(e) => setStore((s) => ({ ...s, tax_registration_status: e.target.value }))}
              disabled={!canWrite}
              className={selectClassName}
            >
              <option value="pending">Pending / Planning to register</option>
              <option value="registered">Registered</option>
              <option value="exempt">Exempt</option>
            </select>
          </FormField>
          <FormField label="GSTIN (Only enter after official registration)" htmlFor="st-gstin">
            <input
              id="st-gstin"
              value={store.gstin || ''}
              onChange={(e) => setStore((s) => ({ ...s, gstin: e.target.value }))}
              disabled={!canWrite}
              placeholder="Unconfigured"
              className={inputClassName}
            />
          </FormField>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <FormField label="Support Hours (Leave blank until confirmed)" htmlFor="st-hours">
            <input
              id="st-hours"
              value={store.support_hours || ''}
              onChange={(e) => setStore((s) => ({ ...s, support_hours: e.target.value }))}
              disabled={!canWrite}
              placeholder="Unconfigured"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Business Description" htmlFor="st-desc">
            <input
              id="st-desc"
              value={store.business_description || ''}
              onChange={(e) => setStore((s) => ({ ...s, business_description: e.target.value }))}
              disabled={!canWrite}
              placeholder="Home décor and ceramic vases"
              className={inputClassName}
            />
          </FormField>
        </div>
        <div className="mt-4">
          <FormField label="Business Address" htmlFor="st-addr">
            <textarea
              id="st-addr"
              rows={2}
              value={store.business_address || ''}
              onChange={(e) => setStore((s) => ({ ...s, business_address: e.target.value }))}
              disabled={!canWrite}
              placeholder="Udupi, Karnataka, India (expand when confirmed)"
              className={textareaClassName}
            />
          </FormField>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Storefront Policy Notes"
          subtitle="Leave blank until official shipping, return, privacy, and terms copy are approved."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Shipping Policy Note" htmlFor="st-ship-pol">
            <textarea
              id="st-ship-pol"
              rows={2}
              value={store.shipping_policy_note || ''}
              onChange={(e) => setStore((s) => ({ ...s, shipping_policy_note: e.target.value }))}
              disabled={!canWrite}
              className={textareaClassName}
            />
          </FormField>
          <FormField label="Return & Refund Policy Note" htmlFor="st-ret-pol">
            <textarea
              id="st-ret-pol"
              rows={2}
              value={store.return_policy_note || ''}
              onChange={(e) => setStore((s) => ({ ...s, return_policy_note: e.target.value }))}
              disabled={!canWrite}
              className={textareaClassName}
            />
          </FormField>
          <FormField label="Privacy Policy Note" htmlFor="st-priv-pol">
            <textarea
              id="st-priv-pol"
              rows={2}
              value={store.privacy_policy_note || ''}
              onChange={(e) => setStore((s) => ({ ...s, privacy_policy_note: e.target.value }))}
              disabled={!canWrite}
              className={textareaClassName}
            />
          </FormField>
          <FormField label="Terms & Conditions Note" htmlFor="st-terms-pol">
            <textarea
              id="st-terms-pol"
              rows={2}
              value={store.terms_note || ''}
              onChange={(e) => setStore((s) => ({ ...s, terms_note: e.target.value }))}
              disabled={!canWrite}
              className={textareaClassName}
            />
          </FormField>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Shipping Configuration (Third-Party Courier & Fixed Fee)"
          subtitle="Leave blank until courier provider and fixed INR fee are finalized by the owner."
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Courier Provider (Optional)" htmlFor="sh-prov">
            <input
              id="sh-prov"
              value={shipping.courier_provider || ''}
              onChange={(e) => setShipping((sh) => ({ ...sh, courier_provider: e.target.value }))}
              disabled={!canWrite}
              placeholder="Pending selection"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Fixed Shipping Fee (INR)" htmlFor="sh-fee">
            <input
              id="sh-fee"
              value={fixedFeeRupees}
              onChange={(e) => setFixedFeeRupees(e.target.value)}
              disabled={!canWrite}
              placeholder="Unset"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Free-Shipping Threshold (INR, Optional)" htmlFor="sh-free">
            <input
              id="sh-free"
              value={freeThresholdRupees}
              onChange={(e) => setFreeThresholdRupees(e.target.value)}
              disabled={!canWrite}
              placeholder="None"
              className={inputClassName}
            />
          </FormField>
        </div>
        <div className="mt-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={shipping.is_active}
              onChange={(e) => setShipping((sh) => ({ ...sh, is_active: e.target.checked }))}
              disabled={!canWrite || !fixedFeeRupees.trim()}
              className="h-4 w-4 accent-aura-burgundy"
            />
            Activate fixed shipping rule (requires Fixed Shipping Fee)
          </label>
        </div>
      </Card>

      {canWrite ? (
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            <Save className="inline h-4 w-4" /> Save Settings
          </Button>
        </div>
      ) : null}
    </form>
  );
}
