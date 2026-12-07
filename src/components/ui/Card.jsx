export function Card({ children, className = '', padding = 'p-5 sm:p-6' }) {
  return (
    <section
      className={`rounded-xl border border-aura-border bg-aura-warm-white shadow-card ${padding} ${className}`}
    >
      {children}
    </section>
  );
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-serif text-lg font-semibold text-aura-charcoal">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-sm text-aura-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
