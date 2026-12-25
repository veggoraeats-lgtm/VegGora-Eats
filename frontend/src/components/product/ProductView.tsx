"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, Check, Clock, Flame, Minus, Plus, ShieldCheck, ShoppingBag, Truck, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { formatINR } from "@/src/lib/format";
import { catalog } from "@/src/lib/services";
import type { Variant } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import { useSiteConfig } from "@/src/hooks/useSiteData";
import { useCartStore } from "@/src/store/cartStore";
import { useUiStore } from "@/src/store/uiStore";
import Button from "@/src/components/ui/Button";
import { Badge, ErrorState, Skeleton } from "@/src/components/ui/Feedback";
import SectionHeading from "@/src/components/ui/SectionHeading";
import { Price, SmartImage, Stars } from "@/src/components/ui/Visuals";
import VegMark from "@/src/components/ui/VegMark";
import { humanize } from "@/src/lib/format";
import { Breadcrumb } from "./ProductListing";
import ProductRail from "./ProductRail";
import ReviewsSection from "./ReviewsSection";
import WishlistButton from "./WishlistButton";

function ProductSkeleton() {
  return (
    <div className="container-x grid gap-10 py-10 lg:grid-cols-2">
      <Skeleton className="aspect-square w-full rounded-[var(--radius-xl)]" />
      <div className="space-y-4"><Skeleton className="h-5 w-1/4" /><Skeleton className="h-10 w-4/5" /><Skeleton className="h-8 w-1/3" /><Skeleton className="h-32 w-full" /></div>
    </div>
  );
}

export default function ProductView() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { config } = useSiteConfig();
  const add = useCartStore((s) => s.add);
  const setCartOpen = useUiStore((s) => s.setCartOpen);
  const { data: product, error, loading, refetch } = useQuery(() => catalog.product(slug), [slug]);
  const related = useQuery(() => catalog.related(product!._id), [product?._id], { enabled: !!product });

  const [variantId, setVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [imgIndex, setImgIndex] = useState(0);

  useEffect(() => { setVariantId(null); setQty(1); setImgIndex(0); }, [slug]);

  const variants = useMemo(() => product?.variants.filter((v) => v.isActive !== false) ?? [], [product]);
  const variant: Variant | undefined = useMemo(
    () => variants.find((v) => v._id === (variantId ?? product?.defaultVariantId)) ?? variants.find((v) => v.stock > 0) ?? variants[0],
    [variants, variantId, product?.defaultVariantId]
  );
  const gallery = useMemo(() => {
    if (!product) return [];
    const own = variant && !variant.useProductImages ? variant.images : [];
    return own.length ? [...own, ...product.images] : product.images;
  }, [product, variant]);

  if (loading && !product) return <ProductSkeleton />;
  if (error || !product || !variant) return <ErrorState message={error ?? "This product is not available."} onRetry={refetch} />;

  const outOfStock = variant.stock <= 0;
  const lowStock = !outOfStock && variant.stock <= 5;
  const addToCart = (goCheckout = false) => {
    const res = add(product, variant, qty);
    if (!res.ok) return toast.error(res.message ?? "Could not add to cart");
    if (res.message) toast.message(res.message);
    if (goCheckout) router.push("/checkout"); else { toast.success("Added to your cart"); setCartOpen(true); }
  };
  const perk = "flex items-start gap-3 text-sm text-text-secondary";

  return (
    <div className="pb-28 lg:pb-0">
      <div className="container-x pt-6">
        <Breadcrumb items={[
          { label: "Home", href: "/" }, { label: "Shop", href: "/shop" },
          ...(product.category ? [{ label: product.category.name, href: `/shop?category=${product.category.slug}` }] : []),
          { label: product.name },
        ]} />

        <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div className="lg:sticky lg:top-[170px] lg:self-start">
            <div className="grid gap-3 sm:grid-cols-[84px_1fr]">
              <div className="no-scrollbar order-2 flex gap-2.5 overflow-x-auto sm:order-1 sm:max-h-[560px] sm:flex-col sm:overflow-y-auto">
                {gallery.map((img, i) => (
                  <button key={img.url + i} onClick={() => setImgIndex(i)} aria-label={`Show image ${i + 1}`} aria-current={i === imgIndex}
                    className={cn("h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 bg-surface-2 transition", i === imgIndex ? "border-primary" : "border-transparent hover:border-border-strong")}>
                    <SmartImage src={img.url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
              <div className="group relative order-1 aspect-square overflow-hidden rounded-[var(--radius-xl)] bg-surface-2 sm:order-2">
                <SmartImage src={gallery[imgIndex]?.url ?? gallery[0]?.url} alt={product.name} eager className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
                {variant.discountPercent > 0 && <span className="absolute left-4 top-4 rounded-full bg-berry px-3 py-1.5 text-xs font-bold text-white">{variant.discountPercent}% off</span>}
              </div>
            </div>
          </div>

          <div>
            {product.vendor && (
              <Link href={`/store/${product.vendor.slug}`} className="inline-flex flex-wrap items-center gap-x-2 text-sm font-semibold text-primary hover:underline">
                {product.vendor.storeName}{product.vendor.verifiedBadge && <BadgeCheck className="h-4 w-4" aria-label="Verified" />}
                {product.vendor.distanceKm != null && <span className="font-medium text-text-muted">· {product.vendor.distanceKm < 1 ? "under 1" : product.vendor.distanceKm.toFixed(1)} km{product.vendor.etaMins ? ` · ${product.vendor.etaMins} min` : ""}</span>}
              </Link>
            )}
            {product.serviceable === false && <p className="mt-3 rounded-xl bg-warning-light px-4 py-2.5 text-sm font-semibold text-warning">This kitchen does not deliver to your pincode. Try another location.</p>}
            {product.vendor && product.vendor.isOpen === false && <p className="mt-3 rounded-xl bg-surface-2 px-4 py-2.5 text-sm font-semibold text-text-secondary">Currently closed · {product.vendor.openLabel}</p>}
            <h1 className="mt-2 flex items-start gap-3 text-4xl font-semibold leading-[1.1] sm:text-5xl"><VegMark className="mt-3 h-5 w-5" />{product.name}</h1>
            {product.brand && <p className="mt-1 text-sm text-text-muted">by {product.brand}</p>}
            {product.ratingCount > 0 && (
              <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm"><Stars value={product.ratingAvg} size={16} /><span className="font-semibold">{product.ratingAvg.toFixed(1)}</span><span className="text-text-muted underline">{product.ratingCount} reviews</span></a>
            )}
            {product.shortDescription && <p className="mt-5 text-[15px] leading-relaxed text-text-secondary">{product.shortDescription}</p>}

            <div className="mt-6"><Price price={variant.price} selling={variant.sellingPrice} size="xl" /><p className="mt-1 text-xs text-text-muted">Inclusive of all taxes</p></div>

            <div className="mt-7">
              <p className="mb-3 text-sm font-bold">{variants.length > 1 ? "Choose size" : "Pack"}: <span className="font-semibold text-text-secondary">{variant.label}</span></p>
              <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Product variants">
                {variants.map((v) => {
                  const selected = v._id === variant._id;
                  return (
                    <button key={v._id} role="radio" aria-checked={selected} onClick={() => { setVariantId(v._id); setQty(1); setImgIndex(0); }}
                      className={cn("relative min-w-[110px] rounded-2xl border-2 px-4 py-3 text-left transition", selected ? "border-primary bg-primary-light/50" : "border-border-strong bg-surface hover:border-primary/60", v.stock <= 0 && "opacity-60")}>
                      <span className="block text-sm font-bold">{v.label}</span>
                      <span className="block text-[13px] text-text-secondary">{formatINR(v.sellingPrice)}</span>
                      {v.stock <= 0 && <span className="absolute -top-2 right-2 rounded-full bg-foreground px-2 py-0.5 text-[10px] font-bold text-white">Sold out</span>}
                      {selected && <Check className="absolute right-2.5 top-2.5 h-4 w-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              {outOfStock ? <Badge tone="red">Out of stock</Badge> : lowStock ? <Badge tone="amber">Only {variant.stock} left</Badge> : <Badge tone="green">In stock</Badge>}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <div className="flex h-13 items-center rounded-full border border-border-strong bg-surface">
                <button aria-label="Decrease quantity" disabled={qty <= 1 || outOfStock} onClick={() => setQty((q) => q - 1)} className="px-4 py-3 hover:text-primary disabled:opacity-30"><Minus className="h-4 w-4" /></button>
                <span className="w-8 text-center font-bold" aria-live="polite">{qty}</span>
                <button aria-label="Increase quantity" disabled={qty >= variant.stock || outOfStock} onClick={() => setQty((q) => q + 1)} className="px-4 py-3 hover:text-primary disabled:opacity-30"><Plus className="h-4 w-4" /></button>
              </div>
              <Button size="lg" className="flex-1 sm:flex-none sm:min-w-[200px]" disabled={outOfStock} onClick={() => addToCart(false)}><ShoppingBag className="h-5 w-5" />Add to cart</Button>
              <WishlistButton productId={product._id} withLabel className="h-13" />
            </div>
            <Button variant="accent" size="lg" full className="mt-3" disabled={outOfStock} onClick={() => addToCart(true)}>Buy it now</Button>

            <dl className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {product.prepTimeMins ? <div className="rounded-2xl bg-surface-2 p-3.5"><Clock className="h-4 w-4 text-primary" /><dt className="mt-1.5 text-[11px] font-bold text-text-muted">PREP TIME</dt><dd className="text-sm font-bold">{product.prepTimeMins} min</dd></div> : null}
              {product.serves ? <div className="rounded-2xl bg-surface-2 p-3.5"><Users className="h-4 w-4 text-primary" /><dt className="mt-1.5 text-[11px] font-bold text-text-muted">SERVES</dt><dd className="text-sm font-bold">{product.serves}</dd></div> : null}
              {product.spiceLevel && product.spiceLevel !== "none" ? <div className="rounded-2xl bg-surface-2 p-3.5"><Flame className="h-4 w-4 text-berry" /><dt className="mt-1.5 text-[11px] font-bold text-text-muted">SPICE</dt><dd className="text-sm font-bold capitalize">{product.spiceLevel}</dd></div> : null}
              {product.netQuantity ? <div className="rounded-2xl bg-surface-2 p-3.5"><ShieldCheck className="h-4 w-4 text-primary" /><dt className="mt-1.5 text-[11px] font-bold text-text-muted">NET QTY</dt><dd className="text-sm font-bold">{product.netQuantity}</dd></div> : null}
            </dl>
            {!!product.dietaryTags?.length && <div className="mt-4 flex flex-wrap gap-2">{product.dietaryTags.map((t) => <span key={t} className="rounded-full bg-primary-light px-3 py-1 text-xs font-bold text-primary">{humanize(t)}</span>)}</div>}

            <ul className="mt-7 space-y-3.5 rounded-[var(--radius-lg)] border border-border bg-surface p-5">
              <li className={perk}><Truck className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span>{config.freeShippingAbove ? <>Free delivery on orders above <b className="text-foreground">{formatINR(config.freeShippingAbove)}</b> from this kitchen.</> : "Delivered to your door."}</span></li>
              <li className={perk}><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span>100% vegan{product.vendor?.veganReviewed ? ", reviewed by the Veggora team." : "."} Cancel before it is prepared for a full refund.</span></li>
              {product.isPreorder && <li className={perk}><Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span>Made to order. Please order at least <b className="text-foreground">{product.leadTimeHours ?? 24} hours</b> in advance.</span></li>}
            </ul>

            {product.description && (
              <div className="mt-10"><h2 className="mb-3 text-2xl font-semibold">About this dish</h2><div className="prose-veg whitespace-pre-line">{product.description}</div></div>
            )}
            {(product.ingredients || !!product.allergens?.length || product.shelfLife || product.storageInstructions || product.manufacturer?.name) && (
              <div className="mt-8 divide-y divide-border rounded-[var(--radius-lg)] border border-border bg-surface text-sm">
                {product.ingredients && <div className="p-5"><p className="font-bold">Ingredients</p><p className="mt-1 text-text-secondary">{product.ingredients}</p></div>}
                {!!product.allergens?.length && <div className="p-5"><p className="font-bold">Allergen information</p><p className="mt-1 text-text-secondary">Contains: {product.allergens.join(", ")}</p></div>}
                {product.shelfLife && <div className="p-5"><p className="font-bold">Best before</p><p className="mt-1 text-text-secondary">{product.shelfLife}</p></div>}
                {product.storageInstructions && <div className="p-5"><p className="font-bold">Storage</p><p className="mt-1 text-text-secondary">{product.storageInstructions}</p></div>}
                {product.manufacturer?.name && <div className="p-5"><p className="font-bold">Manufactured / packed by</p><p className="mt-1 text-text-secondary">{product.manufacturer.name}{product.manufacturer.address ? `, ${product.manufacturer.address}` : ""}</p></div>}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="container-x mt-20"><ReviewsSection productId={product._id} onChanged={refetch} /></div>

      {!!related.data?.length && (
        <div className="container-x mt-20"><SectionHeading title="You may also like" /><ProductRail products={related.data} /></div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 p-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0"><p className="truncate text-xs text-text-muted">{variant.label}</p><p className="text-lg font-bold">{formatINR(variant.sellingPrice * qty)}</p></div>
          <Button className="ml-auto flex-1" size="lg" disabled={outOfStock} onClick={() => addToCart(false)}>{outOfStock ? "Sold out" : "Add to cart"}</Button>
        </div>
      </div>
    </div>
  );
}
