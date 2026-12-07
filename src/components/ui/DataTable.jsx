import { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { EmptyState } from './StateViews';

export function DataTable({
  columns,
  rows,
  searchPlaceholder = 'Search...',
  searchKeys = [],
  filtersSlot = null,
  pageSize = 10,
  emptyTitle = 'No records found',
  emptyDescription = 'Add a record or adjust your search and filter criteria.',
  emptyAction = null,
  getRowKey = (row) => row.id,
}) {
  const [query, setQuery] = useState('');
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || searchKeys.length === 0) return rows;
    return rows.filter((row) =>
      searchKeys.some((key) => {
        const val = typeof key === 'function' ? key(row) : row[key];
        return String(val ?? '').toLowerCase().includes(q);
      })
    );
  }, [rows, query, searchKeys]);

  const sorted = useMemo(() => {
    if (!sortCol) return filtered;
    const colDef = columns.find((c) => c.key === sortCol);
    if (!colDef) return filtered;
    return [...filtered].sort((a, b) => {
      const av = colDef.sortValue ? colDef.sortValue(a) : a[sortCol];
      const bv = colDef.sortValue ? colDef.sortValue(b) : b[sortCol];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv), 'en-IN', { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortCol, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key) => {
    if (sortCol === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {(searchKeys.length > 0 || filtersSlot) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {searchKeys.length > 0 ? (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-aura-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="min-h-[42px] w-full rounded-lg border border-aura-border bg-aura-warm-white pl-9 pr-3 text-sm text-aura-charcoal placeholder:text-aura-taupe focus:border-aura-burgundy focus:outline-none"
              />
            </div>
          ) : (
            <div />
          )}
          {filtersSlot ? <div className="flex flex-wrap items-center gap-2">{filtersSlot}</div> : null}
        </div>
      )}

      {pagedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-aura-border bg-aura-warm-white shadow-card">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-aura-border text-left text-sm">
              <thead className="bg-aura-cream/80 text-xs font-semibold uppercase tracking-wide text-aura-muted">
                <tr>
                  {columns.map((col) => (
                    <th key={col.key} scope="col" className={`px-4 py-3.5 ${col.headerClassName || ''}`}>
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-aura-charcoal"
                        >
                          <span>{col.label}</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-aura-border/80">
                {pagedRows.map((row) => (
                  <tr key={getRowKey(row)} className="hover:bg-aura-cream/40">
                    {columns.map((col) => (
                      <td key={col.key} className={`px-4 py-3.5 align-middle ${col.cellClassName || ''}`}>
                        {col.render ? col.render(row) : row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 border-t border-aura-border bg-aura-cream/40 px-4 py-3 text-xs text-aura-muted sm:flex-row">
            <span>
              Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of{' '}
              {sorted.length} records
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                aria-label="Previous page"
                className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-aura-border bg-aura-warm-white text-aura-charcoal hover:bg-aura-cream disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-medium text-aura-charcoal tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                aria-label="Next page"
                className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-aura-border bg-aura-warm-white text-aura-charcoal hover:bg-aura-cream disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
