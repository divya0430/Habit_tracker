import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary: "bg-btn text-white hover:bg-btn-hover shadow-sm",
  secondary: "border border-line bg-lavender text-deep hover:bg-soft",
  ghost: "text-muted-strong hover:bg-lavender hover:text-ink",
  danger: "bg-danger text-card hover:opacity-90",
};
const SIZES = { sm: "px-3 py-1.5 text-[13px] gap-1.5", md: "px-4 py-2.5 text-sm gap-2", icon: "h-9 w-9 justify-center" };

export default function Button({ variant = "primary", size = "md", loading = false, className = "", children, disabled, type = "button", ...rest }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
