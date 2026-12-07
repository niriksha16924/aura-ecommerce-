import { useCallback, useEffect, useState } from 'react';
import { Archive, Edit2, ImagePlus, Layers, Package, Plus, Star, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import {
  buildOptionSignature,
  computeDiscountPercent,
  formatPaiseToINR,
  paiseToRupeeInput,
  parseRupeesToPaise,
  slugify,
} from '../lib/formatters';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, selectClassName, textareaClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';
import { StorageImage } from '../components/ui/StorageImage';

const EMPTY_PRODUCT = {
  id: null,
  name: '',
  slug: '',
  sku: '',
  category_id: '',
  supplier_id: '',
  tax_category_id: '',
  product_type: 'physical',
  status: 'draft',
  short_description: '',
  description: '',
  mrp_rupees: '',
  selling_rupees: '',
  cost_rupees: '',
  has_variants: false,
  is_featured: false,
};

export function ProductsPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission('products.write');

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [taxCategories, setTaxCategories] = useState([]);
  const [optionTypes, setOptionTypes] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Product Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [attrs, setAttrs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Variants & Images Drawer/Modal
  const [detailProduct, setDetailProduct] = useState(null);
  const [detailTab, setDetailTab] = useState('variants');
  const [variants, setVariants] = useState([]);
  const [images, setImages] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Add Variant Form
  const [variantForm, setVariantForm] = useState({
    sku: '',
    title: '',
    mrp_rupees: '',
    selling_rupees: '',
    options: { size: '', color: '', material: '', style: '' },
  });
  const [addingVariant, setAddingVariant] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prodRes, catRes, supRes, taxRes, optRes] = await Promise.all([
        supabase
          .from('products')
          .select(`
            *,
            category:categories(id, name),
            supplier:suppliers(id, name),
            images:product_images(id, storage_path, is_primary, display_order),
            variants:product_variants(id, is_active)
          `)
          .order('created_at', { ascending: false }),
        supabase.from('categories').select('id, name, is_active').order('name'),
        supabase.from('suppliers').select('id, name, is_active').order('name'),
        supabase.from('tax_categories').select('id, name, code').order('name'),
        supabase.from('product_option_types').select('*').order('display_order'),
      ]);

      if (prodRes.error) throw prodRes.error;
      setProducts(prodRes.data || []);
      setCategories(catRes.data || []);
      setSuppliers(supRes.data || []);
      setTaxCategories(taxRes.data || []);
      setOptionTypes(optRes.data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load products.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setForm({
      ...EMPTY_PRODUCT,
      category_id: categories[0]?.id || '',
    });
    setAttrs([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = async (prod) => {
    setForm({
      id: prod.id,
      name: prod.name,
      slug: prod.slug,
      sku: prod.sku,
      category_id: prod.category_id || '',
      supplier_id: prod.supplier_id || '',
      tax_category_id: prod.tax_category_id || '',
      product_type: prod.product_type,
      status: prod.status,
      short_description: prod.short_description || '',
      description: prod.description || '',
      mrp_rupees: paiseToRupeeInput(prod.mrp_paise),
      selling_rupees: paiseToRupeeInput(prod.selling_price_paise),
      cost_rupees: paiseToRupeeInput(prod.cost_price_paise),
      has_variants: prod.has_variants,
      is_featured: prod.is_featured,
    });
    setFormError('');
    setModalOpen(true);

    const { data } = await supabase
      .from('product_attributes')
      .select('id, attr_key, attr_value')
      .eq('product_id', prod.id)
      .order('display_order');
    setAttrs(data || []);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setFormError('');

    const name = form.name.trim();
    const slug = slugify(form.slug || name);
    const sku = form.sku.trim().toUpperCase();
    const mrpPaise = parseRupeesToPaise(form.mrp_rupees);
    const sellingPaise = parseRupeesToPaise(form.selling_rupees);
    const costPaise = form.cost_rupees ? parseRupeesToPaise(form.cost_rupees) : null;

    if (!name || !slug || !sku) {
      setFormError('Product name, slug, and SKU are required.');
      return;
    }
    if (!form.category_id) {
      setFormError('Please select a category first.');
      return;
    }
    if (Number.isNaN(mrpPaise) || mrpPaise === null || mrpPaise < 0) {
      setFormError('Enter a valid non-negative MRP in INR (up to 2 decimals).');
      return;
    }
    if (Number.isNaN(sellingPaise) || sellingPaise === null || sellingPaise < 0) {
      setFormError('Enter a valid non-negative selling price in INR.');
      return;
    }
    if (sellingPaise > mrpPaise) {
      setFormError('Selling price cannot exceed MRP.');
      return;
    }
    if (costPaise !== null && (Number.isNaN(costPaise) || costPaise < 0)) {
      setFormError('Cost price must be a valid non-negative amount.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        slug,
        sku,
        category_id: form.category_id,
        supplier_id: form.supplier_id || null,
        tax_category_id: form.tax_category_id || null,
        product_type: form.product_type,
        status: form.status,
        short_description: form.short_description.trim() || null,
        description: form.description.trim() || null,
        mrp_paise: mrpPaise,
        selling_price_paise: sellingPaise,
        cost_price_paise: costPaise,
        has_variants: Boolean(form.has_variants),
        is_featured: Boolean(form.is_featured),
        updated_by: user?.id || null,
      };

      let productId = form.id;
      if (productId) {
        const { error: upErr } = await supabase.from('products').update(payload).eq('id', productId);
        if (upErr) throw upErr;
      } else {
        const { data, error: insErr } = await supabase
          .from('products')
          .insert({ ...payload, created_by: user?.id || null })
          .select('id')
          .single();
        if (insErr) throw insErr;
        productId = data.id;
      }

      // Sync product_attributes cleanly
      await supabase.from('product_attributes').delete().eq('product_id', productId);
      const validAttrs = attrs
        .filter((a) => a.attr_key.trim() && a.attr_value.trim())
        .map((a, idx) => ({
          product_id: productId,
          attr_key: a.attr_key.trim(),
          attr_value: a.attr_value.trim(),
          display_order: idx,
        }));
      if (validAttrs.length > 0) {
        const { error: attrErr } = await supabase.from('product_attributes').insert(validAttrs);
        if (attrErr) throw attrErr;
      }

      await logAdminActivity(form.id ? 'product.update' : 'product.create', 'products', productId, {
        name,
        sku,
        status: payload.status,
      });

      setSuccess(`Product "${name}" saved.`);
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (prod, tab = 'variants') => {
    setDetailProduct(prod);
    setDetailTab(tab);
    setDetailError('');
    setDetailLoading(true);
    setVariantForm({
      sku: `${prod.sku}-`,
      title: '',
      mrp_rupees: paiseToRupeeInput(prod.mrp_paise),
      selling_rupees: paiseToRupeeInput(prod.selling_price_paise),
      options: { size: '', color: '', material: '', style: '' },
    });

    try {
      const [varRes, imgRes] = await Promise.all([
        supabase
          .from('product_variants')
          .select(`
            *,
            option_links:product_variant_option_values(
              option_value:product_option_values(value, option_type:product_option_types(code, name))
            )
          `)
          .eq('product_id', prod.id)
          .order('created_at'),
        supabase
          .from('product_images')
          .select('*')
          .eq('product_id', prod.id)
          .order('display_order'),
      ]);
      if (varRes.error) throw varRes.error;
      if (imgRes.error) throw imgRes.error;
      setVariants(varRes.data || []);
      setImages(imgRes.data || []);
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Failed to load variants & images.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAddVariant = async (e) => {
    e.preventDefault();
    if (!detailProduct) return;
    setDetailError('');

    const entries = Object.entries(variantForm.options)
      .filter(([, val]) => val.trim() !== '')
      .map(([optionCode, value]) => ({ optionCode, value: value.trim() }));

    if (entries.length === 0) {
      setDetailError('Select at least one option (Size, Color, Material, or Style) for this variant.');
      return;
    }

    const signature = buildOptionSignature(entries);
    if (variants.some((v) => v.option_signature === signature)) {
      setDetailError('A variant with this exact option combination already exists on this product.');
      return;
    }

    const sku = variantForm.sku.trim().toUpperCase();
    const title = variantForm.title.trim() || entries.map((x) => x.value).join(' / ');
    const mrpPaise = parseRupeesToPaise(variantForm.mrp_rupees);
    const sellingPaise = parseRupeesToPaise(variantForm.selling_rupees);

    if (!sku || Number.isNaN(mrpPaise) || Number.isNaN(sellingPaise) || sellingPaise > mrpPaise) {
      setDetailError('Provide a valid SKU and ensure selling price does not exceed MRP.');
      return;
    }

    setAddingVariant(true);
    try {
      // Ensure option values exist in product_option_values
      const typeByCode = new Map(optionTypes.map((t) => [t.code, t.id]));
      const optionValueIds = [];

      for (const entry of entries) {
        const optionTypeId = typeByCode.get(entry.optionCode);
        if (!optionTypeId) continue;
        const norm = entry.value.toLowerCase();

        const { data: existingVal } = await supabase
          .from('product_option_values')
          .select('id')
          .eq('option_type_id', optionTypeId)
          .eq('normalized_value', norm)
          .maybeSingle();

        if (existingVal) {
          optionValueIds.push(existingVal.id);
        } else {
          const { data: insertedVal, error: ovErr } = await supabase
            .from('product_option_values')
            .insert({ option_type_id: optionTypeId, value: entry.value, normalized_value: norm })
            .select('id')
            .single();
          if (ovErr) throw ovErr;
          optionValueIds.push(insertedVal.id);
        }
      }

      const { data: createdVariant, error: vErr } = await supabase
        .from('product_variants')
        .insert({
          product_id: detailProduct.id,
          sku,
          title,
          option_signature: signature,
          mrp_paise: mrpPaise,
          selling_price_paise: sellingPaise,
          is_active: true,
        })
        .select('*')
        .single();
      if (vErr) throw vErr;

      if (optionValueIds.length > 0) {
        const { error: linkErr } = await supabase
          .from('product_variant_option_values')
          .insert(optionValueIds.map((ovId) => ({ variant_id: createdVariant.id, option_value_id: ovId })));
        if (linkErr) throw linkErr;
      }

      if (!detailProduct.has_variants) {
        await supabase.from('products').update({ has_variants: true }).eq('id', detailProduct.id);
      }

      await logAdminActivity('variant.create', 'product_variants', createdVariant.id, {
        product_id: detailProduct.id,
        sku,
        signature,
      });

      await openDetails(detailProduct, 'variants');
      await loadAll();
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Failed to add variant.'));
    } finally {
      setAddingVariant(false);
    }
  };

  const handleToggleVariant = async (variant) => {
    try {
      const { error: err } = await supabase
        .from('product_variants')
        .update({ is_active: !variant.is_active })
        .eq('id', variant.id);
      if (err) throw err;
      await logAdminActivity('variant.toggle', 'product_variants', variant.id, {
        is_active: !variant.is_active,
      });
      await openDetails(detailProduct, 'variants');
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Could not update variant.'));
    }
  };

  const handleUploadProductImages = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !detailProduct) return;
    setDetailError('');

    for (const file of files) {
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
        setDetailError('Only JPG, PNG, WebP, or AVIF images are allowed.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setDetailError(`File "${file.name}" exceeds the 5 MB limit.`);
        return;
      }
    }

    setUploadingImages(true);
    try {
      const hasPrimary = images.some((i) => i.is_primary);
      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const path = `products/${detailProduct.id}/${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { error: upErr } = await supabase.storage.from('aura-media').upload(path, file);
        if (upErr) throw upErr;

        const { error: insErr } = await supabase.from('product_images').insert({
          product_id: detailProduct.id,
          storage_path: path,
          alt_text: detailProduct.name,
          display_order: images.length + idx,
          is_primary: !hasPrimary && idx === 0,
          created_by: user?.id || null,
        });
        if (insErr) throw insErr;
      }

      await logAdminActivity('product.images_upload', 'products', detailProduct.id, {
        count: files.length,
      });
      await openDetails(detailProduct, 'images');
      await loadAll();
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Failed to upload product image(s).'));
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSetPrimaryImage = async (img) => {
    if (!detailProduct) return;
    try {
      await supabase
        .from('product_images')
        .update({ is_primary: false })
        .eq('product_id', detailProduct.id);
      const { error: err } = await supabase
        .from('product_images')
        .update({ is_primary: true })
        .eq('id', img.id);
      if (err) throw err;
      await openDetails(detailProduct, 'images');
      await loadAll();
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Failed to set primary image.'));
    }
  };

  const handleDeleteImage = async (img) => {
    try {
      await supabase.storage.from('aura-media').remove([img.storage_path]);
      const { error: err } = await supabase.from('product_images').delete().eq('id', img.id);
      if (err) throw err;
      await logAdminActivity('product.image_delete', 'product_images', img.id, {
        product_id: detailProduct.id,
      });
      await openDetails(detailProduct, 'images');
      await loadAll();
    } catch (err) {
      setDetailError(formatSupabaseError(err, 'Failed to remove image.'));
    }
  };

  const handleArchiveProduct = async (prod) => {
    const nextStatus = prod.status === 'archived' ? 'draft' : 'archived';
    try {
      const { error: err } = await supabase
        .from('products')
        .update({ status: nextStatus, updated_by: user?.id || null })
        .eq('id', prod.id);
      if (err) throw err;
      await logAdminActivity('product.status_change', 'products', prod.id, { status: nextStatus });
      setSuccess(`Product "${prod.name}" marked ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to update product status.'));
    }
  };

  const visibleProducts =
    statusFilter === 'all' ? products : products.filter((p) => p.status === statusFilter);

  const columns = [
    {
      key: 'name',
      label: 'Product',
      sortable: true,
      render: (row) => {
        const primary =
          row.images?.find((i) => i.is_primary) || row.images?.[0];
        return (
          <div className="flex items-center gap-3">
            <StorageImage path={primary?.storage_path} alt={row.name} className="h-12 w-10 rounded-lg object-cover" />
            <div>
              <p className="font-medium text-aura-charcoal">{row.name}</p>
              <p className="text-xs text-aura-muted">
                SKU: {row.sku} · {row.category?.name || 'Uncategorized'}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'product_type',
      label: 'Type',
      render: (row) => <Badge variant="neutral">{row.product_type}</Badge>,
    },
    {
      key: 'selling_price_paise',
      label: 'Pricing (INR)',
      sortable: true,
      cellClassName: 'tabular-nums',
      render: (row) => {
        const disc = computeDiscountPercent(row.mrp_paise, row.selling_price_paise);
        return (
          <div>
            <span className="font-semibold text-aura-charcoal">
              {formatPaiseToINR(row.selling_price_paise)}
            </span>
            {disc > 0 ? (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-aura-muted line-through">{formatPaiseToINR(row.mrp_paise)}</span>
                <span className="font-semibold text-aura-burgundy">-{disc}%</span>
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'variants',
      label: 'Variants',
      render: (row) => (
        <span className="text-xs text-aura-muted tabular-nums">
          {row.variants?.length || 0} {row.variants?.length === 1 ? 'variant' : 'variants'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <Badge status={row.status}>{row.status}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {canWrite ? (
            <Button size="sm" variant="secondary" onClick={() => openEdit(row)}>
              <Edit2 className="inline h-3.5 w-3.5" /> Edit
            </Button>
          ) : null}
          <Button size="sm" variant="secondary" onClick={() => openDetails(row, 'variants')}>
            <Layers className="inline h-3.5 w-3.5" /> Variants & Media
          </Button>
          {canWrite ? (
            <Button size="sm" variant="ghost" onClick={() => handleArchiveProduct(row)}>
              <Archive className="inline h-3.5 w-3.5" /> {row.status === 'archived' ? 'Restore' : 'Archive'}
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  if (loading) return <LoadingState message="Loading product catalogue..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-aura-muted">
          Manage physical and digital home décor products, pricing in INR, attributes, variants, and
          Supabase Storage media.
        </p>
        {canWrite ? (
          <Button onClick={openCreate}>
            <Plus className="inline h-4 w-4" /> New Product
          </Button>
        ) : null}
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <DataTable
        columns={columns}
        rows={visibleProducts}
        searchPlaceholder="Search products by name or SKU..."
        searchKeys={['name', 'sku', (r) => r.category?.name]}
        filtersSlot={
          <select
            aria-label="Filter products by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[42px] rounded-lg border border-aura-border bg-aura-warm-white px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        }
        emptyTitle="No products in catalogue yet"
        emptyDescription="Create a category first, then add your ceramic vases and décor pieces."
        emptyAction={
          canWrite && categories.length > 0 ? (
            <Button onClick={openCreate}>
              <Package className="inline h-4 w-4" /> Create First Product
            </Button>
          ) : null
        }
      />

      {/* Product Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Product' : 'Create Product'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <ErrorAlert message={formError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Product Title" htmlFor="prod-name" required>
              <input
                id="prod-name"
                value={form.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({ ...f, name: val, slug: f.id ? f.slug : slugify(val) }));
                }}
                className={inputClassName}
                placeholder="e.g. Fluted Ivory Ceramic Vase"
              />
            </FormField>

            <FormField label="URL Slug" htmlFor="prod-slug" required>
              <input
                id="prod-slug"
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))}
                className={inputClassName}
              />
            </FormField>

            <FormField label="SKU / Product Code" htmlFor="prod-sku" required>
              <input
                id="prod-sku"
                value={form.sku}
                onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))}
                className={inputClassName}
                placeholder="AURA-VASE-001"
              />
            </FormField>

            <FormField label="Category" htmlFor="prod-cat" required>
              <select
                id="prod-cat"
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                className={selectClassName}
              >
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Product Type" htmlFor="prod-type" required>
              <select
                id="prod-type"
                value={form.product_type}
                onChange={(e) => setForm((f) => ({ ...f, product_type: e.target.value }))}
                className={selectClassName}
              >
                <option value="physical">Physical</option>
                <option value="digital">Digital</option>
              </select>
            </FormField>

            <FormField label="Status" htmlFor="prod-status" required>
              <select
                id="prod-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className={selectClassName}
              >
                <option value="draft">Draft</option>
                <option value="active">Active / Published</option>
                <option value="archived">Archived</option>
              </select>
            </FormField>

            <FormField label="MRP (INR)" htmlFor="prod-mrp" required>
              <input
                id="prod-mrp"
                value={form.mrp_rupees}
                onChange={(e) => setForm((f) => ({ ...f, mrp_rupees: e.target.value }))}
                className={inputClassName}
                placeholder="1499.00"
              />
            </FormField>

            <FormField
              label="Selling Price (INR)"
              htmlFor="prod-sell"
              required
              hint="Must be less than or equal to MRP"
            >
              <input
                id="prod-sell"
                value={form.selling_rupees}
                onChange={(e) => setForm((f) => ({ ...f, selling_rupees: e.target.value }))}
                className={inputClassName}
                placeholder="1299.00"
              />
            </FormField>

            <FormField label="Cost Price (INR, Optional)" htmlFor="prod-cost">
              <input
                id="prod-cost"
                value={form.cost_rupees}
                onChange={(e) => setForm((f) => ({ ...f, cost_rupees: e.target.value }))}
                className={inputClassName}
                placeholder="Optional internal cost"
              />
            </FormField>

            <FormField label="Supplier (Optional)" htmlFor="prod-sup">
              <select
                id="prod-sup"
                value={form.supplier_id}
                onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
                className={selectClassName}
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Tax Category (Optional)" htmlFor="prod-tax">
              <select
                id="prod-tax"
                value={form.tax_category_id}
                onChange={(e) => setForm((f) => ({ ...f, tax_category_id: e.target.value }))}
                className={selectClassName}
              >
                <option value="">Unassigned (GST Pending)</option>
                {taxCategories.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Short Description" htmlFor="prod-short">
            <input
              id="prod-short"
              value={form.short_description}
              onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
              className={inputClassName}
            />
          </FormField>

          <FormField label="Full Description" htmlFor="prod-desc">
            <textarea
              id="prod-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className={textareaClassName}
            />
          </FormField>

          {/* Product Attributes */}
          <div className="rounded-xl border border-aura-border bg-aura-cream/50 p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-aura-charcoal">Specifications & Attributes</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setAttrs((a) => [...a, { attr_key: '', attr_value: '' }])}
              >
                <Plus className="inline h-3.5 w-3.5" /> Add Attribute
              </Button>
            </div>
            {attrs.length === 0 ? (
              <p className="text-xs text-aura-muted">
                No attributes added yet (e.g., Dimensions, Material, Care Instructions).
              </p>
            ) : (
              <div className="space-y-2">
                {attrs.map((attr, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      placeholder="Key (e.g. Dimensions)"
                      value={attr.attr_key}
                      onChange={(e) =>
                        setAttrs((list) =>
                          list.map((item, i) => (i === idx ? { ...item, attr_key: e.target.value } : item))
                        )
                      }
                      className={inputClassName}
                    />
                    <input
                      placeholder="Value (e.g. 22 cm × 12 cm)"
                      value={attr.attr_value}
                      onChange={(e) =>
                        setAttrs((list) =>
                          list.map((item, i) => (i === idx ? { ...item, attr_value: e.target.value } : item))
                        )
                      }
                      className={inputClassName}
                    />
                    <button
                      type="button"
                      onClick={() => setAttrs((list) => list.filter((_, i) => i !== idx))}
                      aria-label="Remove attribute"
                      className="p-2 text-aura-error hover:bg-aura-warm-white rounded-lg"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.has_variants}
                onChange={(e) => setForm((f) => ({ ...f, has_variants: e.target.checked }))}
                className="h-4 w-4 accent-aura-burgundy"
              />
              Product uses variants
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
                className="h-4 w-4 accent-aura-burgundy"
              />
              Featured item
            </label>
          </div>

          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {form.id ? 'Save Product' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Variants & Images Modal */}
      <Modal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct ? `${detailProduct.name} — Variants & Media` : ''}
        subtitle={detailProduct ? `SKU: ${detailProduct.sku}` : ''}
        maxWidth="max-w-4xl"
      >
        {detailProduct ? (
          <div className="space-y-5">
            <div className="flex gap-2 border-b border-aura-border pb-3">
              <Button
                size="sm"
                variant={detailTab === 'variants' ? 'primary' : 'secondary'}
                onClick={() => setDetailTab('variants')}
              >
                Variants ({variants.length})
              </Button>
              <Button
                size="sm"
                variant={detailTab === 'images' ? 'primary' : 'secondary'}
                onClick={() => setDetailTab('images')}
              >
                Images ({images.length})
              </Button>
            </div>

            <ErrorAlert message={detailError} onDismiss={() => setDetailError('')} />

            {detailLoading ? (
              <LoadingState message="Loading product details..." />
            ) : detailTab === 'variants' ? (
              <div className="space-y-5">
                {variants.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-aura-sand p-4 text-center text-sm text-aura-muted">
                    No variants defined yet. Products without variants track stock at the product level.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-aura-border">
                    <table className="min-w-full divide-y divide-aura-border text-sm">
                      <thead className="bg-aura-cream text-xs uppercase text-aura-muted">
                        <tr>
                          <th className="px-3 py-2 text-left">Variant</th>
                          <th className="px-3 py-2 text-left">SKU</th>
                          <th className="px-3 py-2 text-left">Options</th>
                          <th className="px-3 py-2 text-left">Price</th>
                          <th className="px-3 py-2 text-left">Status</th>
                          <th className="px-3 py-2 text-left">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-aura-border">
                        {variants.map((v) => (
                          <tr key={v.id}>
                            <td className="px-3 py-2 font-medium">{v.title}</td>
                            <td className="px-3 py-2 text-xs text-aura-muted">{v.sku}</td>
                            <td className="px-3 py-2 text-xs">
                              {v.option_links
                                ?.map((l) => `${l.option_value?.option_type?.name}: ${l.option_value?.value}`)
                                .join(' · ')}
                            </td>
                            <td className="px-3 py-2 tabular-nums">
                              {formatPaiseToINR(v.selling_price_paise)}
                            </td>
                            <td className="px-3 py-2">
                              <Badge status={v.is_active ? 'active' : 'inactive'}>
                                {v.is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            <td className="px-3 py-2">
                              {canWrite ? (
                                <Button size="sm" variant="ghost" onClick={() => handleToggleVariant(v)}>
                                  {v.is_active ? 'Deactivate' : 'Activate'}
                                </Button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {canWrite ? (
                  <form
                    onSubmit={handleAddVariant}
                    className="space-y-4 rounded-xl border border-aura-border bg-aura-cream/40 p-4"
                  >
                    <p className="font-semibold text-sm text-aura-charcoal">Add Variant</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {['size', 'color', 'material', 'style'].map((optKey) => (
                        <FormField
                          key={optKey}
                          label={optKey.charAt(0).toUpperCase() + optKey.slice(1)}
                          htmlFor={`var-opt-${optKey}`}
                        >
                          <input
                            id={`var-opt-${optKey}`}
                            value={variantForm.options[optKey]}
                            onChange={(e) =>
                              setVariantForm((vf) => ({
                                ...vf,
                                options: { ...vf.options, [optKey]: e.target.value },
                              }))
                            }
                            placeholder={`Optional ${optKey}`}
                            className={inputClassName}
                          />
                        </FormField>
                      ))}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-4">
                      <FormField label="Variant SKU" htmlFor="var-sku" required>
                        <input
                          id="var-sku"
                          value={variantForm.sku}
                          onChange={(e) =>
                            setVariantForm((vf) => ({ ...vf, sku: e.target.value.toUpperCase() }))
                          }
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="Label (Optional)" htmlFor="var-title">
                        <input
                          id="var-title"
                          value={variantForm.title}
                          onChange={(e) => setVariantForm((vf) => ({ ...vf, title: e.target.value }))}
                          placeholder="Auto from options"
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="MRP (INR)" htmlFor="var-mrp" required>
                        <input
                          id="var-mrp"
                          value={variantForm.mrp_rupees}
                          onChange={(e) => setVariantForm((vf) => ({ ...vf, mrp_rupees: e.target.value }))}
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="Selling (INR)" htmlFor="var-sell" required>
                        <input
                          id="var-sell"
                          value={variantForm.selling_rupees}
                          onChange={(e) =>
                            setVariantForm((vf) => ({ ...vf, selling_rupees: e.target.value }))
                          }
                          className={inputClassName}
                        />
                      </FormField>
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" loading={addingVariant}>
                        <Plus className="inline h-4 w-4" /> Add Variant
                      </Button>
                    </div>
                  </form>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                {canWrite ? (
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-aura-burgundy/40 bg-aura-cream/50 px-4 py-5 text-sm font-medium text-aura-burgundy hover:bg-aura-blush/30">
                    <ImagePlus className="h-5 w-5" />
                    <span>
                      {uploadingImages
                        ? 'Uploading to Supabase Storage...'
                        : 'Upload Product Images (JPG, PNG, WebP, AVIF · max 5 MB)'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleUploadProductImages}
                      disabled={uploadingImages}
                      className="sr-only"
                    />
                  </label>
                ) : null}

                {images.length === 0 ? (
                  <p className="py-6 text-center text-sm text-aura-muted">
                    No product images uploaded yet.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {images.map((img) => (
                      <div
                        key={img.id}
                        className="overflow-hidden rounded-xl border border-aura-border bg-aura-warm-white p-3"
                      >
                        <StorageImage
                          path={img.storage_path}
                          alt={img.alt_text || detailProduct.name}
                          className="h-44 w-full rounded-lg object-cover"
                        />
                        <div className="mt-3 flex items-center justify-between gap-2">
                          {img.is_primary ? (
                            <Badge variant="gold">
                              <Star className="h-3 w-3" /> Primary
                            </Badge>
                          ) : canWrite ? (
                            <Button size="sm" variant="secondary" onClick={() => handleSetPrimaryImage(img)}>
                              Set Primary
                            </Button>
                          ) : (
                            <span />
                          )}
                          {canWrite ? (
                            <Button size="sm" variant="ghost" onClick={() => handleDeleteImage(img)}>
                              <Trash2 className="h-3.5 w-3.5 text-aura-error" />
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
