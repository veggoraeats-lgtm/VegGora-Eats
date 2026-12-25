"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/src/lib/cn";
import type { ProductQuery } from "@/src/lib/services";
import type { Paged, Product } from "@/src/lib/types";
import { useCategories } from "@/src/hooks/useSiteData";
import { useLocationStore } from "@/src/store/locationStore";
import UnserviceableView from "@/src/components/location/UnserviceableView";
import { useQuery } from "@/src/hooks/useQuery";
import Modal from "@/src/components/ui/Modal";
import Button from "@/src/components/ui/Button";
import Pagination from "@/src/components/ui/Pagination";
import { Select } from "@/src/components/ui/Field";
import { EmptyState, ErrorState } from "@/src/components/ui/Feedback";
import ProductCard, { ProductCardSkeleton } from "./ProductCard";

const SORTS = [
  ["newest", "Newest first"], ["popular", "Most popular"], ["rating", "Top rated"],
  ["price_asc", "Price: low to high"], ["price_desc", "Price: high to low"],
] as const;
const PAGE_SIZE = 12;

interface Props {
  fetcher: (q: ProductQuery) => Promise<Paged<Product>>;
  title: string;
  subtitle?: string;
  showCategories?: boolean;
  header?: React.ReactNode;
}

export default function ProductListing({ fetcher, title, subtitle, showCategories = true, header }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { categories } = useCategories();
  const pincode = useLocationStore((st) => st.pincode);
  const [drawer, setDrawer] = useState(false);

  const query: ProductQuery = useMemo(() => ({
    q: sp.get("q") || undefined,
    category: sp.get("category") || undefined,
    subCategory: sp.get("subCategory") || undefined,
    minPrice: sp.get("minPrice") ? Number(sp.get("minPrice")) : undefined,
    maxPrice: sp.get("maxPrice") ? Number(sp.get("maxPrice")) : undefined,
    rating: sp.get("rating") ? Number(sp.get("rating")) : undefined,
    inStock: sp.get("inStock") === "1" ? true : undefined,
    sort: (sp.get("sort") as ProductQuery["sort"]) || "newest",
    page: Number(sp.get("page")) || 1,
    limit: PAGE_SIZE,
  }), [sp]);

  const setParams = useCallback((patch: Record<string, string | undefined>, resetPage = true) => {
    const next = new URLSearchParams(sp.toString());
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (resetPage) next.delete("page");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }, [sp, router, pathname]);

  const { data, error, loading, refetch } = useQuery(() => fetcher(query), [JSON.stringify(query), pincode]);
  useEffect(() => { if (query.page && query.page > 1) window.scrollTo({ top: 0, behavior: "smooth" }); }, [query.page]);

  const activeCat = categories.find((c) => c.slug === query.category || c._id === query.category);
  const chips: { label: string; clear: Record<string, undefined> }[] = [];
  if (query.q) chips.push({ label: `“${query.q}”`, clear: { q: undefined } });
  if (activeCat) chips.push({ label: activeCat.name, clear: { category: undefined, subCategory: undefined } });
  const activeSub = activeCat?.subCategories?.find((s) => s.slug === query.subCategory);
  if (activeSub) chips.push({ label: activeSub.name, clear: { subCategory: undefined } });
  if (query.minPrice || query.maxPrice) chips.push({ label: `₹${query.minPrice ?? 0} – ${query.maxPrice ? `₹${query.maxPrice}` : "any"}`, clear: { minPrice: undefined, maxPrice: undefined } });
  if (query.rating) chips.push({ label: `${query.rating}★ & up`, clear: { rating: undefined } });
  if (query.inStock) chips.push({ label: "In stock", clear: { inStock: undefined } });

  const [min, setMin] = useState(String(query.minPrice ?? ""));
  const [max, setMax] = useState(String(query.maxPrice ?? ""));
  useEffect(() => { setMin(String(query.minPrice ?? "")); setMax(String(query.maxPrice ?? "")); }, [query.minPrice, query.maxPrice]);

  const Filters = (
    <div className="space-y-7">
      {showCategories && (
        <div>
          <h3 className="mb-3 font-sans text-sm font-bold">Category</h3>
          <ul className="space-y-0.5">
            <li><button onClick={() => setParams({ category: undefined, subCategory: undefined })} className={cn("w-full rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface-2", !activeCat && "bg-primary-light font-semibold text-primary")}>All products</button></li>
            {categories.map((c) => (
              <li key={c._id}>
                <button onClick={() => setParams({ category: c.slug, subCategory: undefined })} className={cn("w-full rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface-2", activeCat?._id === c._id && "bg-primary-light font-semibold text-primary")}>{c.name}</button>
                {activeCat?._id === c._id && !!c.subCategories?.length && (
                  <ul className="my-1 ml-3 space-y-0.5 border-l border-border pl-3">
                    {c.subCategories.map((s) => (
                      <li key={s._id}><button onClick={() => setParams({ subCategory: query.subCategory === s.slug ? undefined : s.slug })} className={cn("w-full rounded-lg px-3 py-1.5 text-left text-[13px] hover:bg-surface-2", query.subCategory === s.slug && "font-bold text-primary")}>{s.name}</button></li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h3 className="mb-3 font-sans text-sm font-bold">Price</h3>
        <div className="flex items-center gap-2">
          <input value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Min" aria-label="Minimum price" className="w-full rounded-xl border border-border-strong bg-surface px-3 py-2 text-sm outline-none focus:border-primary" />
          <span className="text-text-muted">–</span>
          <input value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Max" aria-label="Maximum price" className="w-full rounded-xl border border-border-strong bg-surface px-3 py-2 text-sm outline-none focus:border-primary" />
        </div>
        <Button size="sm" variant="secondary" className="mt-2.5" onClick={() => setParams({ minPrice: min || undefined, maxPrice: max || undefined })}>Apply price</Button>
      </div>
      <div>
        <h3 className="mb-3 font-sans text-sm font-bold">Rating</h3>
        <div className="flex flex-wrap gap-2">
          {[4, 3].map((r) => (
            <button key={r} onClick={() => setParams({ rating: query.rating === r ? undefined : String(r) })} aria-pressed={query.rating === r}
              className={cn("rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition", query.rating === r ? "border-primary bg-primary text-white" : "border-border-strong hover:border-primary")}>{r}★ & up</button>
          ))}
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
        <input type="checkbox" checked={!!query.inStock} onChange={(e) => setParams({ inStock: e.target.checked ? "1" : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
        In stock only
      </label>
    </div>
  );

  if (data?.serviceable === false) return <UnserviceableView compact />;

  return (
    <div className="container-x py-8 sm:py-10">
      {header}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold sm:text-5xl">{activeCat && showCategories ? activeCat.name : title}</h1>
          <p className="mt-1.5 text-sm text-text-secondary">{subtitle ?? (data ? `${data.pagination.total} ${data.pagination.total === 1 ? "product" : "products"}` : "Loading products")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setDrawer(true)}><SlidersHorizontal className="h-4 w-4" />Filters</Button>
          <Select aria-label="Sort products" value={query.sort} onChange={(e) => setParams({ sort: e.target.value })} className="h-9 w-auto rounded-full py-0 text-[13px] font-semibold">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
      </div>

      {!!chips.length && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button key={c.label} onClick={() => setParams(c.clear)} className="group flex items-center gap-1.5 rounded-full bg-primary-light px-3.5 py-1.5 text-[13px] font-semibold text-primary">
              {c.label}<X className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
            </button>
          ))}
          <button onClick={() => router.replace(pathname, { scroll: false })} className="px-2 text-[13px] font-semibold text-text-secondary underline underline-offset-4">Clear all</button>
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[250px_1fr]">
        <aside className="hidden lg:block"><div className="sticky top-[168px] max-h-[calc(100vh-190px)] overflow-y-auto pr-3">{Filters}</div></aside>
        <div>
          {error && !data ? <ErrorState message={error} onRetry={refetch} /> : loading && !data ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)}</div>
          ) : !data?.items.length ? (
            <EmptyState title="No products match" text="Try removing a filter or searching for something else." action={<Button variant="outline" onClick={() => router.replace(pathname, { scroll: false })}>Clear filters</Button>} />
          ) : (
            <div className={cn("grid grid-cols-2 gap-x-4 gap-y-9 transition-opacity sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4", loading && "opacity-50")}>
              {data.items.map((p, i) => <ProductCard key={p._id} product={p} priority={i < 4} />)}
            </div>
          )}
          <Pagination className="mt-12" pagination={data?.pagination} onChange={(page) => setParams({ page: String(page) }, false)} />
        </div>
      </div>

      <Modal open={drawer} onClose={() => setDrawer(false)} side="left" title="Filters" footer={<Button full onClick={() => setDrawer(false)}>Show {data?.pagination.total ?? ""} results</Button>}>{Filters}</Modal>
    </div>
  );
}

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-[13px] text-text-muted">
      {items.map((it, i) => (
        <span key={it.label} className="flex items-center gap-1.5">
          {it.href ? <Link href={it.href} className="hover:text-primary">{it.label}</Link> : <span className="text-foreground">{it.label}</span>}
          {i < items.length - 1 && <span>/</span>}
        </span>
      ))}
    </nav>
  );
}
