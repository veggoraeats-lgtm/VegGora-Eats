"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { discountPercent } from "@/src/lib/format";
import type { Product } from "@/src/lib/types";
import { useCartStore } from "@/src/store/cartStore";
import { useUiStore } from "@/src/store/uiStore";
import { Price, SmartImage, Stars } from "@/src/components/ui/Visuals";
import VegMark from "@/src/components/ui/VegMark";
import WishlistButton from "./WishlistButton";

export default function ProductCard({ product, className, priority }: { product: Product; className?: string; priority?: boolean }) {
  const add = useCartStore((s) => s.add);
  const setCartOpen = useUiStore((s) => s.setCartOpen);
  const active = product.variants.filter((v) => v.isActive !== false);
  const cheapest = [...active].sort((a, b) => a.sellingPrice - b.sellingPrice)[0];
  const price = cheapest?.price ?? product.minPrice;
  const selling = cheapest?.sellingPrice ?? product.minSellingPrice;
  const off = discountPercent(price, selling);
  const inStock = product.inStock ?? active.some((v) => v.stock > 0);
  const singleVariant = active.length === 1 ? active[0] : null;
  const hasRange = product.maxSellingPrice > product.minSellingPrice;
  const href = `/product/${product.slug}`;

  const quickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!singleVariant) return;
    const r = add(product, singleVariant, 1);
    if (!r.ok) return toast.error(r.message ?? "Could not add to cart");
    toast.success("Added to your cart");
    setCartOpen(true);
  };

  return (
    <article className={cn("group relative flex flex-col", className)}>
      <Link href={href} className="relative block aspect-[4/5] overflow-hidden rounded-[var(--radius-lg)] bg-surface-2">
        <SmartImage src={product.images[0]?.url} alt={product.name} eager={priority}
          className={cn("absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105", product.images[1] && "group-hover:opacity-0")} />
        {product.images[1] && <SmartImage src={product.images[1].url} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-500 group-hover:scale-100 group-hover:opacity-100" />}
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {off > 0 && <span className="rounded-full bg-berry px-2.5 py-1 text-[11px] font-bold text-white">{off}% off</span>}
          {product.tags?.includes("new-arrival") && <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-ink">New</span>}
        </div>
        {!inStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-[1px]">
            <span className="rounded-full bg-foreground px-4 py-1.5 text-xs font-bold text-white">Sold out</span>
          </div>
        )}
        {inStock && (
          <div className="absolute inset-x-3 bottom-3 translate-y-3 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 max-lg:hidden">
            {singleVariant ? (
              <button onClick={quickAdd} className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-white hover:bg-primary">
                <ShoppingBag className="h-4 w-4" /> Add to cart
              </button>
            ) : (
              <span className="flex h-11 w-full items-center justify-center rounded-full bg-white/95 text-sm font-semibold shadow">Choose size ({active.length})</span>
            )}
          </div>
        )}
      </Link>
      <WishlistButton productId={product._id} className="absolute right-3 top-3" />

      <div className="mt-3 flex flex-1 flex-col px-0.5">
        {product.vendor && (
          <p className="mb-1 flex items-center gap-1.5 text-xs text-text-muted">
            <Link href={`/store/${product.vendor.slug}`} className="truncate font-medium hover:text-primary">{product.vendor.storeName}</Link>
            {product.vendor.distanceKm != null && <span className="shrink-0">· {product.vendor.distanceKm < 1 ? "<1" : product.vendor.distanceKm.toFixed(1)} km{product.vendor.etaMins ? ` · ${product.vendor.etaMins} min` : ""}</span>}
          </p>
        )}
        <Link href={href} className="flex items-start gap-2 text-[15px] font-semibold leading-snug hover:text-primary"><VegMark className="mt-[3px]" /><span className="line-clamp-2">{product.name}</span></Link>
        {product.ratingCount > 0 && (
          <div className="mt-1 flex items-center gap-1.5 text-xs text-text-secondary"><Stars value={product.ratingAvg} size={13} /> {product.ratingAvg.toFixed(1)} <span className="text-text-muted">({product.ratingCount})</span></div>
        )}
        <div className="mt-auto pt-2"><Price price={price} selling={selling} from={hasRange} /></div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-[4/5] rounded-[var(--radius-lg)]" />
      <div className="skeleton mt-3 h-3 w-1/3" /><div className="skeleton mt-2 h-4 w-4/5" /><div className="skeleton mt-2 h-4 w-1/3" />
    </div>
  );
}
