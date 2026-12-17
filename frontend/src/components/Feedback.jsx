import { AlertTriangle, Loader2 } from "lucide-react";
import Button from "./Button";

export function Spinner({ size = 20 }) {
  return <Loader2 size={size} className="animate-spin text-primary" aria-hidden />;
}

export function PageLoader({ label = "Loading…" }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-muted-strong" role="status">
      <Spinner size={22} />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center rounded-xl2 border border-dashed border-line bg-card/60 px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-lavender text-primary">
          <Icon size={28} aria-hidden />
        </span>
      )}
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-muted-strong">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center rounded-xl2 border border-line bg-card px-6 py-10 text-center shadow-card" role="alert">
      <AlertTriangle className="mb-3 text-danger" size={30} aria-hidden />
      <h3 className="text-lg font-semibold">Couldn't load this page</h3>
      <p className="mt-1 max-w-md text-sm text-muted-strong">{message}</p>
      {onRetry && (
        <Button className="mt-5" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function ErrorBanner({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </div>
  );
}

export function Badge({ children, tone = "soft", className = "" }) {
  const tones = {
    soft: "bg-lavender text-deep",
    success: "bg-success/15 text-success",
    warn: "bg-warn/15 text-warn",
    muted: "bg-line/60 text-muted-strong",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}>{children}</span>;
}
