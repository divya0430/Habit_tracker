export function Card({ className = "", children, as: Tag = "section", ...rest }) {
  return (
    <Tag className={`rounded-xl2 border border-line bg-card p-5 shadow-card ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function CardTitle({ children, action, hint }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold leading-tight">{children}</h2>
        {hint && <p className="mt-0.5 text-sm text-muted-strong">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, className = "" }) {
  return (
    <Card className={`flex items-center gap-4 ${className}`}>
      {Icon && (
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lavender text-primary">
          <Icon size={22} aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-sm text-muted-strong">{label}</p>
        <p className="font-display text-3xl font-semibold leading-tight tabular-nums">{value}</p>
        {sub && <p className="truncate text-xs text-muted-strong">{sub}</p>}
      </div>
    </Card>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-muted-strong">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
