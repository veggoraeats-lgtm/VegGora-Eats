import Link from "next/link";
import { BadgeCheck, Bike, Clock, Leaf, Star } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { formatINR } from "@/src/lib/format";
import type { Restaurant } from "@/src/lib/types";
import { SmartImage } from "@/src/components/ui/Visuals";

export const distanceLabel = (km?: number | null) => (km == null ? null : km < 1 ? "Under 1 km" : `${km.toFixed(1)} km`);

export default function RestaurantCard({ r, className }: { r: Restaurant; className?: string }) {
  const dist = distanceLabel(r.distanceKm);
  return (
    <Link href={`/store/${r.slug}`} className={cn("group block", className)}>
      <div className="relative aspect-[16/10] overflow-hidden rounded-[var(--radius-lg)] bg-surface-2">
        <SmartImage src={r.banner?.url ?? r.logo?.url} alt={r.storeName} fallbackLabel={r.storeName} className={cn("h-full w-full object-cover transition duration-700 group-hover:scale-105", !r.isOpen && "grayscale")} />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b1710]/70 via-transparent to-transparent" />
        {r.minOrderValue > 0 && <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-foreground">Min order {formatINR(r.minOrderValue)}</span>}
        <span className={cn("absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold", r.isOpen ? "bg-success text-white" : "bg-foreground text-white")}>{r.isOpen ? "Open" : "Closed"}</span>
        {r.verifiedBadge && <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-ink"><BadgeCheck className="h-3.5 w-3.5" />Verified</span>}
      </div>
      <div className="px-1 pt-3.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-1 font-sans text-[17px] font-bold leading-tight tracking-normal group-hover:text-primary">{r.storeName}</h3>
          {r.rating.count > 0 && (
            <span className="flex shrink-0 items-center gap-1 rounded-lg bg-success px-2 py-0.5 text-xs font-bold text-white"><Star className="h-3 w-3 fill-white" />{r.rating.average.toFixed(1)}</span>
          )}
        </div>
        <p className="mt-1 line-clamp-1 text-sm text-text-secondary">{r.cuisines.length ? r.cuisines.join(" · ") : r.description || "Vegan kitchen"}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-medium text-text-secondary">
          {r.etaMins != null && <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-primary" />{r.etaMins - 5}-{r.etaMins + 5} min</span>}
          {dist && <span className="flex items-center gap-1.5"><Bike className="h-3.5 w-3.5 text-primary" />{dist}</span>}
          {r.deliveryFee === 0 && <span className="flex items-center gap-1.5 text-success"><Leaf className="h-3.5 w-3.5" />Free delivery</span>}
        </div>
        {!r.isOpen && <p className="mt-2 text-xs font-semibold text-warning">{r.openLabel}</p>}
      </div>
    </Link>
  );
}

export function RestaurantCardSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-[16/10] rounded-[var(--radius-lg)]" />
      <div className="skeleton mt-3 h-5 w-2/3" /><div className="skeleton mt-2 h-4 w-1/2" /><div className="skeleton mt-3 h-4 w-3/4" />
    </div>
  );
}
