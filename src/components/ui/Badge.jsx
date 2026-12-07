const VARIANT_CLASSES = {
  neutral: 'bg-aura-cream text-aura-charcoal border-aura-border',
  burgundy: 'bg-aura-burgundy text-white border-aura-burgundy',
  gold: 'bg-aura-gold-soft text-aura-gold border-aura-sand',
  success: 'bg-[#E9F3ED] text-aura-success border-[#BDDAC8]',
  warning: 'bg-[#FBF3E4] text-aura-warning border-[#E8CF9F]',
  error: 'bg-[#FAEAEA] text-aura-error border-[#E7B9BD]',
  info: 'bg-[#EBF2F6] text-aura-info border-[#C4D7E2]',
};

const STATUS_MAP = {
  active: 'success',
  paid: 'success',
  delivered: 'success',
  fulfilled: 'success',
  registered: 'success',
  processed: 'success',
  approved: 'success',
  draft: 'neutral',
  pending: 'warning',
  processing: 'info',
  confirmed: 'info',
  shipped: 'info',
  in_transit: 'info',
  cod_pending: 'warning',
  return_requested: 'warning',
  archived: 'neutral',
  inactive: 'neutral',
  cancelled: 'error',
  failed: 'error',
  rejected: 'error',
  refunded: 'burgundy',
  returned: 'burgundy',
  unfulfilled: 'warning',
};

export function Badge({ children, variant, status, className = '' }) {
  const resolved = variant || STATUS_MAP[String(status || '').toLowerCase()] || 'neutral';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${VARIANT_CLASSES[resolved] || VARIANT_CLASSES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
