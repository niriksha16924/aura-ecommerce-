export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const variants = {
    primary:
      'bg-aura-burgundy text-white hover:bg-aura-burgundy-hover border border-transparent shadow-sm disabled:bg-aura-taupe',
    secondary:
      'bg-aura-warm-white text-aura-charcoal border border-aura-border hover:bg-aura-cream disabled:opacity-60',
    danger:
      'bg-aura-error text-white hover:bg-[#88232A] border border-transparent disabled:opacity-60',
    ghost:
      'bg-transparent text-aura-charcoal hover:bg-aura-blush/50 border border-transparent disabled:opacity-60',
  };

  const sizes = {
    sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-full',
    md: 'min-h-[44px] px-5 py-2 text-sm rounded-full',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 focus-visible:outline-none disabled:cursor-not-allowed ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading ? (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      ) : null}
      <span>{children}</span>
    </button>
  );
}
