import { categoryMeta } from "../utils/format";

export default function CategoryBadge({ category, iconOnly = false }) {
  const { label, icon: Icon } = categoryMeta(category);
  if (iconOnly) {
    return (
      <span title={label} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lavender text-primary">
        <Icon size={20} aria-label={label} />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender px-2.5 py-0.5 text-xs font-semibold text-deep">
      <Icon size={13} aria-hidden />
      {label}
    </span>
  );
}
