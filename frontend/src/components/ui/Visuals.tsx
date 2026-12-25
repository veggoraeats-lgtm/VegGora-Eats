/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { discountPercent, formatINR } from "@/src/lib/format";

/** <img> with a graceful fallback (soft gradient + initial) when the URL is missing or broken. */
export function SmartImage({ src, alt, className, fallbackLabel, eager }: {
  src?: string | null; alt: string; className?: string; fallbackLabel?: string; eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={cn("flex items-center justify-center bg-gradient-to-br from-primary-light via-surface-2 to-surface-3 font-display text-4xl font-semibold text-primary/50", className)} role="img" aria-label={alt}>
        {(fallbackLabel || alt || "V").trim().charAt(0).toUpperCase()}
      </div>
    );
  }
  return <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} className={className} />;
}

export function Stars({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} width={size} height={size} className={i <= Math.round(value) ? "fill-gold text-gold" : "fill-transparent text-border-strong"} />
      ))}
    </span>
  );
}

export function RatingInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} onClick={() => onChange(i)} className="p-0.5">
          <Star className={cn("h-7 w-7 transition", i <= value ? "fill-gold text-gold" : "text-border-strong hover:text-gold")} />
        </button>
      ))}
    </div>
  );
}

export function Price({ price, selling, size = "md", from }: { price: number; selling: number; size?: "sm" | "md" | "lg" | "xl"; from?: boolean }) {
  const off = discountPercent(price, selling);
  const big = { sm: "text-sm", md: "text-base", lg: "text-xl", xl: "text-3xl" }[size];
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      {from && <span className="text-xs text-text-muted">From</span>}
      <span className={cn("font-bold text-foreground", big)}>{formatINR(selling)}</span>
      {off > 0 && (
        <>
          <span className={cn("text-text-muted line-through", size === "xl" ? "text-lg" : "text-xs")}>{formatINR(price)}</span>
          <span className={cn("font-bold text-berry", size === "xl" ? "text-base" : "text-xs")}>{off}% off</span>
        </>
      )}
    </div>
  );
}
