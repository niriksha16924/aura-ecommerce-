/**
 * Safe money & formatting utilities.
 * All DB money fields use integer minor units (paise) to avoid JS floating-point drift.
 */

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
});

export function formatPaiseToINR(paise) {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) {
    return '—';
  }
  return inrFormatter.format(Number(paise) / 100);
}

/**
 * Converts a rupee string like "1499.50" into exact integer paise (149950)
 * using string splitting instead of float multiplication.
 */
export function parseRupeesToPaise(input) {
  if (input === null || input === undefined) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    return NaN;
  }
  const [whole, frac = ''] = raw.split('.');
  const paddedFrac = (frac + '00').slice(0, 2);
  return Number(whole) * 100 + Number(paddedFrac);
}

export function paiseToRupeeInput(paise) {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) {
    return '';
  }
  const n = Number(paise);
  const whole = Math.floor(n / 100);
  const frac = String(Math.abs(n % 100)).padStart(2, '0');
  return frac === '00' ? String(whole) : `${whole}.${frac}`;
}

export function computeDiscountPercent(mrpPaise, sellingPricePaise) {
  const mrp = Number(mrpPaise);
  const selling = Number(sellingPricePaise);
  if (!mrp || mrp <= 0 || selling >= mrp) return 0;
  return Math.round(((mrp - selling) * 100) / mrp);
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFormatter.format(d);
}

export function formatDateOnly(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateFormatter.format(d);
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Produces a canonical option combination signature for uniqueness checks,
 * e.g. [{ optionCode: 'size', value: 'Medium' }, { optionCode: 'color', value: 'Ivory' }]
 * -> "color:ivory|size:medium"
 */
export function buildOptionSignature(entries) {
  return entries
    .filter((e) => e?.optionCode && String(e.value || '').trim())
    .map((e) => `${String(e.optionCode).trim().toLowerCase()}:${String(e.value).trim().toLowerCase()}`)
    .sort()
    .join('|');
}

export function formatBpsToPercent(bps) {
  if (bps === null || bps === undefined) return 'Unconfigured';
  return `${(Number(bps) / 100).toFixed(2)}%`;
}
