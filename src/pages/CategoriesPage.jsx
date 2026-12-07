import { useCallback, useEffect, useState } from 'react';
import { Archive, Edit2, FolderTree, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import { slugify } from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, selectClassName, textareaClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';
import { StorageImage } from '../components/ui/StorageImage';

const EMPTY_FORM = {
  id: null,
  name: '',
  slug: '',
  parent_id: '',
  description: '',
  display_order: 0,
  is_active: true,
  image_path: '',
};

function wouldCreateCycle(categories, editingId, candidateParentId) {
  if (!editingId || !candidateParentId) return false;
  if (editingId === candidateParentId) return true;
  const byId = new Map(categories.map((c) => [c.id, c]));
  let curr = candidateParentId;
  while (curr) {
    if (curr === editingId) return true;
    curr = byId.get(curr)?.parent_id || null;
  }
  return false;
}

export function CategoriesPage() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('categories.write');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase
        .from('categories')
        .select('*')
        .order('display_order', { ascending: true })
        .order('name', { ascending: true });
      if (err) throw err;
      setRows(data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load categories.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const byId = new Map(rows.map((r) => [r.id, r]));

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setForm({
      id: row.id,
      name: row.name,
      slug: row.slug,
      parent_id: row.parent_id || '',
      description: row.description || '',
      display_order: row.display_order ?? 0,
      is_active: row.is_active,
      image_path: row.image_path || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      setFormError('Only JPG, PNG, WebP, or AVIF images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Image size must be 5 MB or less.');
      return;
    }
    setUploading(true);
    setFormError('');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `categories/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from('aura-media').upload(path, file);
      if (upErr) throw upErr;
      setForm((prev) => ({ ...prev, image_path: path }));
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Image upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    const name = form.name.trim();
    const slug = slugify(form.slug || name);

    if (!name) {
      setFormError('Category name is required.');
      return;
    }
    if (!slug) {
      setFormError('A valid URL slug is required.');
      return;
    }
    if (wouldCreateCycle(rows, form.id, form.parent_id || null)) {
      setFormError('Invalid parent category: circular hierarchy is not allowed.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        slug,
        parent_id: form.parent_id || null,
        description: form.description.trim() || null,
        display_order: Number(form.display_order) || 0,
        is_active: Boolean(form.is_active),
        image_path: form.image_path || null,
      };

      if (form.id) {
        const { error: upErr } = await supabase.from('categories').update(payload).eq('id', form.id);
        if (upErr) throw upErr;
        await logAdminActivity('category.update', 'categories', form.id, { name, slug });
        setSuccess(`Category "${name}" updated.`);
      } else {
        const { data, error: insErr } = await supabase
          .from('categories')
          .insert(payload)
          .select('id')
          .single();
        if (insErr) throw insErr;
        await logAdminActivity('category.create', 'categories', data?.id, { name, slug });
        setSuccess(`Category "${name}" created.`);
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Could not save category.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (row) => {
    setError('');
    setSuccess('');
    try {
      const nextState = !row.is_active;
      const { error: err } = await supabase
        .from('categories')
        .update({ is_active: nextState })
        .eq('id', row.id);
      if (err) throw err;
      await logAdminActivity(
        nextState ? 'category.activate' : 'category.deactivate',
        'categories',
        row.id,
        { name: row.name }
      );
      setSuccess(`Category "${row.name}" ${nextState ? 'activated' : 'archived'}.`);
      await loadCategories();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to update category status.'));
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Category',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          <StorageImage path={row.image_path} alt={row.name} className="h-10 w-10 rounded-lg object-cover" />
          <div>
            <p className="font-medium text-aura-charcoal">{row.name}</p>
            <p className="text-xs text-aura-muted">/{row.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'parent_id',
      label: 'Parent Category',
      render: (row) => (row.parent_id ? byId.get(row.parent_id)?.name || '—' : 'Top-level'),
    },
    {
      key: 'display_order',
      label: 'Order',
      sortable: true,
      cellClassName: 'tabular-nums',
    },
    {
      key: 'is_active',
      label: 'Status',
      sortable: true,
      render: (row) => <Badge status={row.is_active ? 'active' : 'archived'}>{row.is_active ? 'Active' : 'Archived'}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) =>
        canWrite ? (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => openEdit(row)}>
              <Edit2 className="inline h-3.5 w-3.5" /> Edit
            </Button>
            <Button size="sm" variant="ghost" onClick={() => handleToggleActive(row)}>
              <Archive className="inline h-3.5 w-3.5" /> {row.is_active ? 'Archive' : 'Restore'}
            </Button>
          </div>
        ) : (
          <span className="text-xs text-aura-muted">Read-only</span>
        ),
    },
  ];

  if (loading) return <LoadingState message="Loading categories..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-aura-muted">
            Organize AURA product categories and subcategories. Dependent categories are archived rather
            than deleted.
          </p>
        </div>
        {canWrite ? (
          <Button onClick={openCreate}>
            <Plus className="inline h-4 w-4" /> New Category
          </Button>
        ) : null}
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <DataTable
        columns={columns}
        rows={rows}
        searchPlaceholder="Search categories by name or slug..."
        searchKeys={['name', 'slug']}
        emptyTitle="No categories created yet"
        emptyDescription="Create your first approved category (e.g. Ceramic Decorative Vases) when ready."
        emptyAction={
          canWrite ? (
            <Button onClick={openCreate}>
              <FolderTree className="inline h-4 w-4" /> Add Category
            </Button>
          ) : null
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Category' : 'Create Category'}
        subtitle="Prevent circular hierarchy; archive instead of deleting categories with products."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorAlert message={formError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category Name" htmlFor="cat-name" required>
              <input
                id="cat-name"
                value={form.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({ ...f, name: val, slug: f.id ? f.slug : slugify(val) }));
                }}
                className={inputClassName}
                placeholder="e.g. Ceramic Decorative Vases"
              />
            </FormField>

            <FormField label="URL Slug" htmlFor="cat-slug" required>
              <input
                id="cat-slug"
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))}
                className={inputClassName}
                placeholder="ceramic-decorative-vases"
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Parent Category" htmlFor="cat-parent">
              <select
                id="cat-parent"
                value={form.parent_id}
                onChange={(e) => setForm((f) => ({ ...f, parent_id: e.target.value }))}
                className={selectClassName}
              >
                <option value="">Top-level (No parent)</option>
                {rows
                  .filter((c) => c.id !== form.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </FormField>

            <FormField label="Display Order" htmlFor="cat-order">
              <input
                id="cat-order"
                type="number"
                value={form.display_order}
                onChange={(e) => setForm((f) => ({ ...f, display_order: e.target.value }))}
                className={inputClassName}
              />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="cat-desc">
            <textarea
              id="cat-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className={textareaClassName}
              placeholder="Optional short category description"
            />
          </FormField>

          <FormField label="Category Thumbnail (Optional)" htmlFor="cat-image" hint="JPG, PNG, WebP or AVIF up to 5 MB">
            <div className="flex items-center gap-4">
              {form.image_path ? (
                <StorageImage path={form.image_path} alt={form.name} className="h-14 w-14 rounded-lg object-cover" />
              ) : null}
              <input
                id="cat-image"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={handleImageUpload}
                disabled={uploading}
                className="text-sm text-aura-muted"
              />
            </div>
          </FormField>

          <label className="flex items-center gap-2 text-sm text-aura-charcoal">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              className="h-4 w-4 accent-aura-burgundy"
            />
            Active category
          </label>

          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving || uploading}>
              {form.id ? 'Save Changes' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
