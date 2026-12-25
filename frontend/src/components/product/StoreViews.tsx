"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BadgeCheck, Bike, Clock, Leaf, MapPin, Phone, Search, ShieldCheck, Star } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { formatINR, humanize } from "@/src/lib/format";
import { catalog } from "@/src/lib/services";
import type { Product } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import { useLocationStore } from "@/src/store/locationStore";
import { EmptyState, ErrorState, PageLoader, Skeleton } from "@/src/components/ui/Feedback";
import { SmartImage } from "@/src/components/ui/Visuals";
import { distanceLabel } from "@/src/components/restaurant/RestaurantCard";
import ProductCard from "./ProductCard";
import ProductListing from "./ProductListing";

const DAY_NAMES: Record<string, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };

/** A restaurant's page: header with trust details, then the menu grouped by category. */
export function StoreView() {
  const { slug } = useParams<{ slug: string }>();
  const pincode = useLocationStore((s) => s.pincode);
  const store = useQuery(() => catalog.store(slug), [slug, pincode]);
  const menu = useQuery(async () => {
    const first = await catalog.storeProducts(slug, { limit: 100, sort: "popular" });
    return first.items;
  }, [slug, pincode]);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<string | null>(null);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { name: string; items: Product[] }>();
    (menu.data ?? []).filter((p) => !q || p.name.toLowerCase().includes(q)).forEach((p) => {
      const key = p.category?.slug ?? "other";
      if (!map.has(key)) map.set(key, { name: p.category?.name ?? "More", items: [] });
      map.get(key)!.items.push(p);
    });
    return [...map.entries()];
  }, [menu.data, search]);

  if (store.loading && !store.data) return <div className="container-x py-10"><Skeleton className="h-72 w-full rounded-[var(--radius-xl)]" /></div>;
  if (store.error || !store.data) return <ErrorState message={store.error ?? "This kitchen is not available."} onRetry={store.refetch} />;
  const s = store.data;
  const dist = distanceLabel(s.distanceKm);
  const hours = s.operating?.openTime ? `${s.operating.openTime} – ${s.operating.closeTime}` : null;

  return (
    <div className="pb-6">
      <div className="container-x pt-5">
        <div className="relative overflow-hidden rounded-[var(--radius-xl)] bg-sidebar">
          <div className="h-52 sm:h-64">
            <SmartImage src={s.banner?.url ?? s.logo?.url} alt="" className="h-full w-full object-cover opacity-80" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b1710] via-[#0b1710]/50 to-transparent" />
          </div>
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-5 p-6 text-white sm:flex-row sm:items-end sm:p-8">
            <span className="block h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-4 border-white/90 bg-surface-2 sm:h-24 sm:w-24"><SmartImage src={s.logo?.url} alt={s.storeName} fallbackLabel={s.storeName} className="h-full w-full object-cover" /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-2">
                {s.verifiedBadge && <span className="flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-ink"><BadgeCheck className="h-3.5 w-3.5" />VegGora Verified</span>}
                {s.veganReviewed && <span className="flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold backdrop-blur"><Leaf className="h-3.5 w-3.5" />Vegan compliance reviewed</span>}
              </div>
              <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">{s.storeName}</h1>
              <p className="mt-1 line-clamp-1 text-sm text-white/80">{s.cuisines?.length ? s.cuisines.join(" · ") : s.description}</p>
            </div>
            {s.rating.count > 0 && <div className="flex shrink-0 items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-foreground"><Star className="h-5 w-5 fill-gold text-gold" /><div><p className="text-lg font-bold leading-none">{s.rating.average.toFixed(1)}</p><p className="text-[11px] text-text-muted">{s.rating.count} reviews</p></div></div>}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { icon: Clock, label: "Delivery in", value: s.etaMins ? `${s.etaMins - 5}-${s.etaMins + 5} min` : `${s.operating?.prepTimeMins ?? 20}+ min prep` },
            { icon: Bike, label: "Distance", value: dist ?? "Near you" },
            { icon: ShieldCheck, label: "Min order", value: s.minOrderValue ? formatINR(s.minOrderValue) : "None" },
            { icon: Bike, label: "Delivery fee", value: s.deliveryFee == null ? "Standard" : s.deliveryFee === 0 ? "Free" : formatINR(s.deliveryFee) },
          ].map((it) => (
            <div key={it.label} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-light text-primary"><it.icon className="h-5 w-5" /></span>
              <div><p className="text-[11px] font-bold text-text-muted">{it.label.toUpperCase()}</p><p className="text-sm font-bold">{it.value}</p></div>
            </div>
          ))}
        </div>
        {!s.isOpen && <p className="mt-4 rounded-2xl bg-warning-light px-5 py-3 text-sm font-semibold text-warning">Currently closed · {s.openLabel}. You can browse the menu.</p>}
        {s.deliversToYou === false && <p className="mt-4 rounded-2xl bg-error-light px-5 py-3 text-sm font-semibold text-error">This kitchen does not deliver to {pincode}. Try a different pincode to order.</p>}
      </div>

      <div className="sticky top-[var(--header-height)] z-30 mt-6 border-y border-border bg-background/95 backdrop-blur lg:top-[124px]">
        <div className="container-x flex items-center gap-3 py-3">
          <div className="no-scrollbar flex flex-1 gap-2 overflow-x-auto">
            {groups.map(([key, g]) => (
              <a key={key} href={`#cat-${key}`} onClick={() => setActive(key)} className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition", active === key ? "bg-foreground text-white" : "bg-surface-2 text-text-secondary hover:bg-surface-3")}>{g.name}</a>
            ))}
          </div>
          <div className="hidden h-10 w-64 items-center gap-2 rounded-full border border-border-strong bg-surface px-3.5 sm:flex"><Search className="h-4 w-4 text-text-muted" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search menu" aria-label="Search menu" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></div>
        </div>
      </div>

      <div className="container-x mt-10 space-y-14">
        {menu.loading && !menu.data ? <PageLoader label="Loading menu" /> : !groups.length ? <EmptyState title={search ? "No dishes match your search" : "The menu is being prepared"} /> : groups.map(([key, g]) => (
          <section key={key} id={`cat-${key}`} className="scroll-mt-48">
            <h2 className="mb-6 text-3xl font-semibold">{g.name} <span className="text-lg font-normal text-text-muted">({g.items.length})</span></h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">{g.items.map((p) => <ProductCard key={p._id} product={p} />)}</div>
          </section>
        ))}
      </div>

      <section className="container-x mt-20" aria-label="About this kitchen">
        <div className="grid gap-6 rounded-[var(--radius-xl)] border border-border bg-surface p-6 sm:p-10 lg:grid-cols-3">
          <div className="lg:col-span-2"><h2 className="text-3xl font-semibold">About {s.storeName}</h2><p className="mt-3 whitespace-pre-line text-text-secondary">{s.description || "A 100% vegan kitchen on Veggora."}</p>
            {s.preOrders?.enabled && <p className="mt-4 rounded-xl bg-primary-light px-4 py-3 text-sm text-primary">Takes pre-orders and custom orders. Please order {s.preOrders.leadTimeHours ?? 24} hours ahead.</p>}
          </div>
          <dl className="space-y-4 text-sm">
            {s.address?.line1 && <div className="flex gap-3"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><dt className="font-bold">Address</dt><dd className="text-text-secondary">{[s.address.line1, s.address.city, s.address.state, s.address.pincode].filter(Boolean).join(", ")}</dd></div></div>}
            {hours && <div className="flex gap-3"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><dt className="font-bold">Hours</dt><dd className="text-text-secondary">{hours}{s.operating?.days?.length ? ` · ${s.operating.days.map((d) => DAY_NAMES[d]).join(", ")}` : ""}</dd></div></div>}
            {s.phone && <div className="flex gap-3"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><dt className="font-bold">Contact</dt><dd className="text-text-secondary">{s.phone}</dd></div></div>}
            {s.fssai?.number && <div className="flex gap-3"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><dt className="font-bold">FSSAI {s.fssai.type ? `(${humanize(s.fssai.type)})` : ""}</dt><dd className="text-text-secondary">Lic. no. {s.fssai.number}</dd></div></div>}
          </dl>
        </div>
      </section>
    </div>
  );
}

export function CollectionView() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <ProductListing
      title="Collection" showCategories={false}
      fetcher={async (q) => {
        const res = await catalog.collection(slug, q);
        return { items: res.data.products, pagination: res.pagination };
      }}
      header={<CollectionBanner slug={slug} />}
    />
  );
}

function CollectionBanner({ slug }: { slug: string }) {
  const { data } = useQuery(() => catalog.collection(slug, { limit: 1 }), [slug]);
  const c = data?.data.collection;
  if (!c) return null;
  return (
    <div className="relative mb-10 isolate overflow-hidden rounded-[var(--radius-xl)] bg-primary-dark px-8 py-14 text-white">
      <SmartImage src={c.image?.url} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-40" />
      <h2 className="text-4xl font-semibold sm:text-5xl">{c.name}</h2>
      {c.description && <p className="mt-3 max-w-xl text-white/80">{c.description}</p>}
    </div>
  );
}

export function CollectionsIndexView() {
  const { data, error, loading, refetch } = useQuery(() => catalog.home(), []);
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState message={error} onRetry={refetch} />;
  const items = data?.collections ?? [];
  return (
    <div className="container-x py-10">
      <h1 className="text-4xl font-semibold sm:text-5xl">Collections</h1>
      {!items.length ? <EmptyState title="No collections yet" /> : (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <Link key={c._id} href={`/collections/${c.slug}`} className="group relative isolate flex aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] bg-primary-dark">
              <SmartImage src={c.image?.url} alt={c.name} fallbackLabel={c.name} className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b1710]/85 to-transparent" />
              <div className="mt-auto p-6 text-white"><h3 className="text-2xl font-semibold">{c.name}</h3></div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
