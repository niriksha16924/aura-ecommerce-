import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ProductCard } from '../../components/storefront/ProductCard';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/ui/StateViews';
import { inputClassName, selectClassName } from '../../components/ui/FormField';

export function ShopPage({ mode = 'shop' }) {
  const { slug: routeCategorySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [facets, setFacets] = useState({ sizes: [], colors: [], materials: [], styles: [] });
  const [pagination, setPagination] = useState({ page: 1, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeCategory = routeCategorySlug || searchParams.get('category') || '';
  const q = searchParams.get('q') || '';
  const size = searchParams.get('size') || '';
  const color = searchParams.get('color') || '';
  const material = searchParams.get('material') || '';
  const style = searchParams.get('style') || '';
  const inStock = searchParams.get('inStock') === 'true';
  const productType = searchParams.get('productType') || '';
  const sort = searchParams.get('sort') || 'featured';
  const page = Number(searchParams.get('page') || 1);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (activeCategory) qs.set('category', activeCategory);
      if (size) qs.set('size', size);
      if (color) qs.set('color', color);
      if (material) qs.set('material', material);
      if (style) qs.set('style', style);
      if (inStock) qs.set('inStock', 'true');
      if (productType) qs.set('productType', productType);
      if (sort) qs.set('sort', sort);
      if (mode === 'collections') qs.set('featured', 'true');
      qs.set('page', String(page));
      qs.set('limit', '24');

      const res = await apiRequest(`/storefront/products?${qs.toString()}`);
      setProducts(res.products || []);
      setCategories(res.categories || []);
      setFacets(res.facets || { sizes: [], colors: [], materials: [], styles: [] });
      setPagination(res.pagination || { page: 1, total: 0, total_pages: 1 });
    } catch (err) {
      setError(err?.message || 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }, [q, activeCategory, size, color, material, style, inStock, productType, sort, page, mode]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const currentCategoryObj = useMemo(
    () => categories.find((c) => c.slug === activeCategory) || null,
    [categories, activeCategory]
  );

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const activeChips = [
    q ? { key: 'q', label: `Search: "${q}"` } : null,
    !routeCategorySlug && activeCategory
      ? { key: 'category', label: `Category: ${currentCategoryObj?.name || activeCategory}` }
      : null,
    size ? { key: 'size', label: `Size: ${size}` } : null,
    color ? { key: 'color', label: `Color: ${color}` } : null,
    material ? { key: 'material', label: `Material: ${material}` } : null,
    style ? { key: 'style', label: `Style: ${style}` } : null,
    inStock ? { key: 'inStock', label: 'In stock only' } : null,
    productType ? { key: 'productType', label: `Type: ${productType}` } : null,
  ].filter(Boolean);

  const pageHeading =
    currentCategoryObj?.name ||
    (mode === 'collections'
      ? 'Curated Collections'
      : mode === 'inspiration'
      ? 'Room Styling & Inspiration'
      : 'Shop Home Décor');

  const FilterControls = (
    <div className="space-y-5">
      <div>
        <label htmlFor="shop-search" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-aura-muted">
          Search
        </label>
        <input
          id="shop-search"
          type="search"
          value={q}
          onChange={(e) => updateFilter('q', e.target.value)}
          placeholder="Vases, ceramic, SKU..."
          className={inputClassName}
        />
      </div>

      {!routeCategorySlug && categories.length > 0 ? (
        <div>
          <label htmlFor="filter-category" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-aura-muted">
            Category
          </label>
          <select
            id="filter-category"
            value={activeCategory}
            onChange={(e) => updateFilter('category', e.target.value)}
            className={selectClassName}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.parent_id ? `— ${c.name}` : c.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {[
        { key: 'size', label: 'Size', values: facets.sizes || [] },
        { key: 'color', label: 'Color', values: facets.colors || [] },
        { key: 'material', label: 'Material', values: facets.materials || [] },
        { key: 'style', label: 'Style', values: facets.styles || [] },
      ].map((facet) =>
        facet.values.length > 0 ? (
          <div key={facet.key}>
            <label
              htmlFor={`filter-${facet.key}`}
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-aura-muted"
            >
              {facet.label}
            </label>
            <select
              id={`filter-${facet.key}`}
              value={searchParams.get(facet.key) || ''}
              onChange={(e) => updateFilter(facet.key, e.target.value)}
              className={selectClassName}
            >
              <option value="">All {facet.label}s</option>
              {facet.values.map((val) => (
                <option key={val} value={val}>
                  {val}
                </option>
              ))}
            </select>
          </div>
        ) : null
      )}

      <div>
        <label htmlFor="filter-type" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-aura-muted">
          Format
        </label>
        <select
          id="filter-type"
          value={productType}
          onChange={(e) => updateFilter('productType', e.target.value)}
          className={selectClassName}
        >
          <option value="">All Formats</option>
          <option value="physical">Physical Décor</option>
          <option value="digital">Digital</option>
        </select>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-aura-charcoal">
        <input
          type="checkbox"
          checked={inStock}
          onChange={(e) => updateFilter('inStock', e.target.checked ? 'true' : '')}
          className="h-4 w-4 rounded border-aura-border text-aura-burgundy focus:ring-aura-burgundy"
        />
        <span>In stock only</span>
      </label>

      {activeChips.length > 0 ? (
        <Button variant="secondary" size="sm" onClick={clearAllFilters} className="w-full">
          Clear All Filters
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-xs text-aura-muted">
        <Link to="/" className="hover:text-aura-burgundy hover:underline">
          Home
        </Link>
        <span>/</span>
        <Link to="/shop" className="hover:text-aura-burgundy hover:underline">
          Shop
        </Link>
        {currentCategoryObj ? (
          <>
            <span>/</span>
            <span className="font-medium text-aura-charcoal">{currentCategoryObj.name}</span>
          </>
        ) : null}
      </nav>

      <div className="flex flex-col justify-between gap-4 border-b border-aura-border pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-aura-charcoal sm:text-4xl">
            {pageHeading}
          </h1>
          <p className="mt-1 text-sm text-aura-muted">
            {currentCategoryObj?.description ||
              'Filter by category, size, color, material, or style to find pieces for your space.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden"
          >
            <SlidersHorizontal className="inline h-4 w-4" aria-hidden="true" /> Filters
          </Button>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs font-medium text-aura-muted">
              Sort:
            </label>
            <select
              id="sort-select"
              value={sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              className="rounded-lg border border-aura-border bg-aura-warm-white px-3 py-2 text-xs font-medium text-aura-charcoal"
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest Arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => updateFilter(chip.key, '')}
              className="inline-flex items-center gap-1.5 rounded-full border border-aura-border bg-aura-warm-white px-3 py-1 text-xs font-medium text-aura-charcoal hover:border-aura-burgundy"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5 text-aura-muted" aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-24 rounded-xl border border-aura-border bg-aura-warm-white p-5 shadow-card">
            <h2 className="mb-4 font-serif text-lg font-semibold text-aura-charcoal">
              Refine Results
            </h2>
            {FilterControls}
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          <p className="mb-4 text-xs font-medium text-aura-muted tabular-nums">
            Showing {products.length} of {pagination.total} piece{pagination.total === 1 ? '' : 's'}
          </p>

          {error ? <ErrorAlert message={error} onRetry={loadProducts} /> : null}

          {loading ? (
            <LoadingState message="Loading AURA catalogue..." />
          ) : products.length === 0 ? (
            <EmptyState
              title="No matching pieces found"
              message="Try clearing some filters or searching with broader terms."
              action={
                activeChips.length > 0 ? (
                  <Button variant="secondary" onClick={clearAllFilters}>
                    Reset Filters
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {pagination.total_pages > 1 ? (
                <div className="mt-8 flex items-center justify-center gap-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => updateFilter('page', String(page - 1))}
                  >
                    Previous
                  </Button>
                  <span className="text-xs font-medium text-aura-muted tabular-nums">
                    Page {pagination.page} of {pagination.total_pages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= pagination.total_pages}
                    onClick={() => updateFilter('page', String(page + 1))}
                  >
                    Next
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-aura-burgundy-deep/60"
            onClick={() => setMobileFiltersOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col bg-aura-warm-white p-6 shadow-drawer">
            <div className="flex items-center justify-between border-b border-aura-border pb-4">
              <h2 className="font-serif text-lg font-semibold text-aura-charcoal">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-aura-cream"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 flex-1 overflow-y-auto">{FilterControls}</div>
            <Button className="mt-4 w-full" onClick={() => setMobileFiltersOpen(false)}>
              Apply Filters
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
