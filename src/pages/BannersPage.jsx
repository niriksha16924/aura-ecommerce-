import { useCallback, useEffect, useState } from 'react';
import { Edit2, Image as ImageIcon, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import { formatDateTime } from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, selectClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';
import { StorageImage } from '../components/ui/StorageImage';

const EMPTY_BANNER = {
  id: null,
  title: '',
  subtitle: '',
  desktop_image_path: '',
  mobile_image_path: '',
  alt_text: '',
  link_target: '',
  display_order: 0,
  status: 'draft',
  starts_at: '',
  ends_at: '',
};

export function BannersPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission('banners.write');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_BANNER);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');

  const loadBanners = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase
        .from('banners')
        .select('*')
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: false });
      if (err) throw err;
      setRows(data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load banners.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const uploadBannerFile = async (e, fieldName) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      setFormError('Only JPG, PNG, WebP, or AVIF images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Banner image size must be 5 MB or less.');
      return;
    }
    setUploading(true);
    setFormError('');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `banners/${Date.now()}-${fieldName}.${ext}`;
      const { error: upErr } = await supabase.storage.from('aura-media').upload(path, file);
      if (upErr) throw upErr;
      setForm((prev) => ({ ...prev, [fieldName]: path }));
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Banner upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      setFormError('Banner title is required.');
      return;
    }
    if (form.starts_at && form.ends_at && new Date(form.ends_at) < new Date(form.starts_at)) {
      setFormError('End date/time must be after start date/time.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        subtitle: form.subtitle.trim() || null,
        desktop_image_path: form.desktop_image_path || null,
        mobile_image_path: form.mobile_image_path || null,
        alt_text: form.alt_text.trim(),
        link_target: form.link_target.trim() || null,
        display_order: Number(form.display_order) || 0,
        status: form.status,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      };
      if (form.id) {
        const { error: err } = await supabase.from('banners').update(payload).eq('id', form.id);
        if (err) throw err;
        await logAdminActivity('banner.update', 'banners', form.id, { title: payload.title });
        setSuccess(`Banner "${payload.title}" updated.`);
      } else {
        const { data, error: err } = await supabase
          .from('banners')
          .insert({ ...payload, created_by: user?.id || null })
          .select('id')
          .single();
        if (err) throw err;
        await logAdminActivity('banner.create', 'banners', data?.id, { title: payload.title });
        setSuccess(`Banner "${payload.title}" created.`);
      }
      setModalOpen(false);
      await loadBanners();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to save banner.'));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Banner',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          <StorageImage
            path={row.desktop_image_path || row.mobile_image_path}
            alt={row.alt_text || row.title}
            className="h-12 w-20 rounded-lg object-cover"
          />
          <div>
            <p className="font-medium text-aura-charcoal">{row.title}</p>
            {row.subtitle ? <p className="text-xs text-aura-muted">{row.subtitle}</p> : null}
          </div>
        </div>
      ),
    },
    { key: 'display_order', label: 'Order', sortable: true, cellClassName: 'tabular-nums' },
    {
      key: 'schedule',
      label: 'Schedule',
      render: (row) => (
        <span className="text-xs text-aura-muted">
          {row.starts_at || row.ends_at
            ? `${row.starts_at ? formatDateTime(row.starts_at) : 'Now'} → ${row.ends_at ? formatDateTime(row.ends_at) : 'Open'}`
            : 'Always when active'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.status}>{row.status}</Badge>,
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
                title: row.title,
                subtitle: row.subtitle || '',
                desktop_image_path: row.desktop_image_path || '',
                mobile_image_path: row.mobile_image_path || '',
                alt_text: row.alt_text || '',
                link_target: row.link_target || '',
                display_order: row.display_order ?? 0,
                status: row.status,
                starts_at: row.starts_at ? row.starts_at.slice(0, 16) : '',
                ends_at: row.ends_at ? row.ends_at.slice(0, 16) : '',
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

  if (loading) return <LoadingState message="Loading homepage banners..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-aura-muted">
          Manage homepage banners and schedules. The public storefront is excluded from Phase 1.
        </p>
        {canWrite ? (
          <Button
            onClick={() => {
              setForm(EMPTY_BANNER);
              setFormError('');
              setModalOpen(true);
            }}
          >
            <Plus className="inline h-4 w-4" /> New Banner
          </Button>
        ) : null}
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <DataTable
        columns={columns}
        rows={rows}
        searchPlaceholder="Search banners by title..."
        searchKeys={['title', 'subtitle']}
        emptyTitle="No banners created yet"
        emptyDescription="Add editorial banners when homepage imagery is approved."
        emptyAction={
          canWrite ? (
            <Button
              onClick={() => {
                setForm(EMPTY_BANNER);
                setFormError('');
                setModalOpen(true);
              }}
            >
              <ImageIcon className="inline h-4 w-4" /> Add Banner
            </Button>
          ) : null
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Banner' : 'Create Banner'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorAlert message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Banner Title" htmlFor="bn-title" required>
              <input
                id="bn-title"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Subtitle (Optional)" htmlFor="bn-sub">
              <input
                id="bn-sub"
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Target Path / URL" htmlFor="bn-link">
              <input
                id="bn-link"
                value={form.link_target}
                onChange={(e) => setForm((f) => ({ ...f, link_target: e.target.value }))}
                placeholder="/collections/ceramic-vases"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Alt Text" htmlFor="bn-alt">
              <input
                id="bn-alt"
                value={form.alt_text}
                onChange={(e) => setForm((f) => ({ ...f, alt_text: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Display Order" htmlFor="bn-order">
              <input
                id="bn-order"
                type="number"
                value={form.display_order}
                onChange={(e) => setForm((f) => ({ ...f, display_order: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Status" htmlFor="bn-status">
              <select
                id="bn-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className={selectClassName}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </FormField>
            <FormField label="Starts At" htmlFor="bn-start">
              <input
                id="bn-start"
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Ends At" htmlFor="bn-end">
              <input
                id="bn-end"
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Desktop Image" htmlFor="bn-desk">
              <input
                id="bn-desk"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(e) => uploadBannerFile(e, 'desktop_image_path')}
                disabled={uploading}
                className="text-xs text-aura-muted"
              />
              {form.desktop_image_path ? (
                <StorageImage path={form.desktop_image_path} alt="Desktop preview" className="mt-2 h-20 w-full rounded-lg object-cover" />
              ) : null}
            </FormField>
            <FormField label="Mobile Image" htmlFor="bn-mob">
              <input
                id="bn-mob"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(e) => uploadBannerFile(e, 'mobile_image_path')}
                disabled={uploading}
                className="text-xs text-aura-muted"
              />
              {form.mobile_image_path ? (
                <StorageImage path={form.mobile_image_path} alt="Mobile preview" className="mt-2 h-20 w-full rounded-lg object-cover" />
              ) : null}
            </FormField>
          </div>

          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving || uploading}>
              Save Banner
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
