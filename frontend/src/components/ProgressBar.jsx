export default function ProgressBar({ value, label, className = "", tone = "primary" }) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`h-2.5 w-full overflow-hidden rounded-full bg-soft ${className}`}
    >
      <div className={`h-full rounded-full transition-[width] duration-500 ${tone === "success" ? "bg-success" : "bg-primary"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
