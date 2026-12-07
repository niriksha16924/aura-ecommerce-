import { AlertCircle, CheckCircle2, Inbox, Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Loading records...' }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-aura-border bg-aura-warm-white px-6 py-12 text-center"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-6 w-6 animate-spin text-aura-burgundy" />
      <p className="text-sm text-aura-muted">{message}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-aura-sand bg-aura-warm-white px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-aura-blush/60 text-aura-burgundy">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="font-serif text-lg font-medium text-aura-charcoal">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-sm text-aura-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorAlert({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-xl border border-[#E7B9BD] bg-[#FAEAEA] px-4 py-3 text-sm text-aura-error"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} className="text-xs font-semibold underline">
          Dismiss
        </button>
      ) : null}
    </div>
  );
}

export function SuccessBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-xl border border-[#BDDAC8] bg-[#E9F3ED] px-4 py-3 text-sm text-aura-success"
    >
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} className="text-xs font-semibold underline">
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
