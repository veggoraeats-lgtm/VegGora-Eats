import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/src/lib/cn";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white hover:bg-primary-dark shadow-[0_6px_18px_-8px_var(--primary)]",
  accent: "bg-accent text-accent-ink hover:brightness-95",
  secondary: "bg-surface-2 text-foreground hover:bg-surface-3",
  outline: "border border-border-strong bg-surface text-foreground hover:border-primary hover:text-primary",
  ghost: "text-text-secondary hover:bg-surface-2 hover:text-foreground",
  danger: "bg-error text-white hover:brightness-95",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-5 text-sm gap-2",
  lg: "h-13 px-7 text-[15px] gap-2.5",
  icon: "h-10 w-10 justify-center",
};

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant; size?: Size; loading?: boolean; href?: string; full?: boolean;
}

export function buttonClass(variant: Variant = "primary", size: Size = "md", full = false, extra?: string) {
  return cn(
    "inline-flex items-center justify-center rounded-full font-semibold transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    variants[variant], sizes[size], full && "w-full", extra
  );
}

export default function Button({ variant = "primary", size = "md", loading, href, full, className, children, disabled, ...rest }: Props) {
  const cls = buttonClass(variant, size, full, className);
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return (
    <button className={cls} disabled={disabled || loading} {...rest}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}
