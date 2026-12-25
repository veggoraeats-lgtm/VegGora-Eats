import Link from "next/link";
import { cn } from "@/src/lib/cn";

export default function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" aria-label="Veggora home" className={cn("inline-flex items-center gap-2", className)}>
      <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", light ? "bg-accent text-accent-ink" : "bg-primary text-white")}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 4c-9 0-14 4-14 10 0 2 .6 3.6 1.6 4.8" />
          <path d="M20 4c0 9-4 14-10 14-1 0-2-.1-2.4-.2" />
          <path d="M4 21c1-5 4-9 9-12" />
        </svg>
      </span>
      <span className={cn("font-display text-[26px] font-semibold leading-none tracking-tight", light ? "text-white" : "text-foreground")}>Veggora</span>
    </Link>
  );
}
