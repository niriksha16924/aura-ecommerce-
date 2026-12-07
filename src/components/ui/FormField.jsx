export function FormField({ label, htmlFor, required, hint, error, children, className = '' }) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label ? (
        <label htmlFor={htmlFor} className="block text-sm font-medium text-aura-charcoal">
          {label}
          {required ? <span className="ml-1 text-aura-error" aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      {children}
      {hint && !error ? <p className="text-xs text-aura-muted">{hint}</p> : null}
      {error ? (
        <p className="text-xs font-medium text-aura-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const inputClassName =
  'w-full min-h-[42px] rounded-lg border border-aura-border bg-aura-warm-white px-3.5 py-2 text-sm text-aura-charcoal placeholder:text-aura-taupe focus:border-aura-burgundy focus:outline-none disabled:bg-aura-cream disabled:cursor-not-allowed';

export const selectClassName =
  'w-full min-h-[42px] rounded-lg border border-aura-border bg-aura-warm-white px-3 py-2 text-sm text-aura-charcoal focus:border-aura-burgundy focus:outline-none disabled:bg-aura-cream disabled:cursor-not-allowed';

export const textareaClassName =
  'w-full rounded-lg border border-aura-border bg-aura-warm-white px-3.5 py-2.5 text-sm text-aura-charcoal placeholder:text-aura-taupe focus:border-aura-burgundy focus:outline-none disabled:bg-aura-cream disabled:cursor-not-allowed';
