import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Truck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, textareaClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';

const EMPTY_SUPPLIER = {
  id: null,
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  gstin: '',
  notes: '',
  is_active: true,
};

export function SuppliersPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('suppliers.write');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase
        .from('suppliers')
        .select('*')
        .order('name', { ascending: true });
      if (err) throw err;
      setRows(data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load suppliers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) {
      setFormError('Supplier / business name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        contact_person: form.contact_person.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        gstin: form.gstin.trim().toUpperCase() || null,
        notes: form.notes.trim() || null,
        is_active: Boolean(form.is_active),
      };
      if (form.id) {
        const { error: err } = await supabase.from('suppliers').update(payload).eq('id', form.id);
        if (err) throw err;
        await logAdminActivity('supplier.update', 'suppliers', form.id, { name: payload.name });
        setSuccess(`Supplier "${payload.name}" updated.`);
      } else {
        const { data, error: err } = await supabase.from('suppliers').insert(payload).select('id').single();
        if (err) throw err;
        await logAdminActivity('supplier.create', 'suppliers', data?.id, { name: payload.name });
        setSuccess(`Supplier "${payload.name}" added.`);
      }
      setModalOpen(false);
      await loadSuppliers();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to save supplier.'));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Supplier / Studio',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium text-aura-charcoal">{row.name}</p>
          {row.contact_person ? <p className="text-xs text-aura-muted">Contact: {row.contact_person}</p> : null}
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Phone / Email',
      render: (row) => (
        <div className="text-xs">
          <p>{row.phone || '—'}</p>
          <p className="text-aura-muted">{row.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'gstin',
      label: 'Supplier GSTIN',
      render: (row) => row.gstin || <span className="text-xs text-aura-muted">Not supplied</span>,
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
                name: row.name,
                contact_person: row.contact_person || '',
                phone: row.phone || '',
                email: row.email || '',
                address: row.address || '',
                gstin: row.gstin || '',
                notes: row.notes || '',
                is_active: row.is_active,
              });
              setFormError('');
              setModalOpen(true);
            }}
          >
            <Edit2 className="inline h-3.5 w-3.5" /> Edit
          </Button>
        ) : (
          <span className="text-xs text-aura-muted">Read-only</span>
        ),
    },
  ];

  if (loading) return <LoadingState message="Loading suppliers..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-aura-muted">
          Internal supplier and procurement contacts for AURA&apos;s single-brand D2C inventory.
        </p>
        {canWrite ? (
          <Button
            onClick={() => {
              setForm(EMPTY_SUPPLIER);
              setFormError('');
              setModalOpen(true);
            }}
          >
            <Plus className="inline h-4 w-4" /> Add Supplier
          </Button>
        ) : null}
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <DataTable
        columns={columns}
        rows={rows}
        searchPlaceholder="Search suppliers by name, contact, or email..."
        searchKeys={['name', 'contact_person', 'email', 'phone']}
        emptyTitle="No suppliers recorded yet"
        emptyDescription="Add ceramic studios, packaging vendors, or procurement contacts as needed."
        emptyAction={
          canWrite ? (
            <Button
              onClick={() => {
                setForm(EMPTY_SUPPLIER);
                setFormError('');
                setModalOpen(true);
              }}
            >
              <Truck className="inline h-4 w-4" /> Add Supplier
            </Button>
          ) : null
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Supplier' : 'Add Supplier'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorAlert message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Business / Supplier Name" htmlFor="sup-name" required>
              <input
                id="sup-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Contact Person" htmlFor="sup-person">
              <input
                id="sup-person"
                value={form.contact_person}
                onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Phone" htmlFor="sup-phone">
              <input
                id="sup-phone"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Email" htmlFor="sup-email">
              <input
                id="sup-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
          </div>
          <FormField label="Supplier GSTIN (Optional, only if supplied)" htmlFor="sup-gstin">
            <input
              id="sup-gstin"
              value={form.gstin}
              onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value }))}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Address" htmlFor="sup-addr">
            <textarea
              id="sup-addr"
              rows={2}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className={textareaClassName}
            />
          </FormField>
          <FormField label="Notes" htmlFor="sup-notes">
            <textarea
              id="sup-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className={textareaClassName}
            />
          </FormField>
          <label className="flex items-center gap-2 text-sm text-aura-charcoal">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="h-4 w-4 accent-aura-burgundy"
            />
            Active supplier
          </label>
          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Supplier
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
