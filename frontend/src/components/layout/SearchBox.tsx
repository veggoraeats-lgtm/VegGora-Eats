"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Search, Tag } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { formatINR } from "@/src/lib/format";
import { catalog } from "@/src/lib/services";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useClickOutside } from "@/src/hooks/useClickOutside";
import { SmartImage } from "@/src/components/ui/Visuals";

type Suggestions = Awaited<ReturnType<typeof catalog.suggestions>>;

export default function SearchBox({ className, autoFocus, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Suggestions | null>(null);
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const debounced = useDebounce(q.trim(), 250);
  useClickOutside(wrap, () => setOpen(false), open);

  useEffect(() => {
    if (debounced.length < 2) { setData(null); return; }
    let cancelled = false;
    setLoading(true);
    catalog.suggestions(debounced).then((d) => !cancelled && setData(d)).catch(() => !cancelled && setData(null)).finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [debounced]);

  const go = (href: string) => { setOpen(false); setActive(-1); onDone?.(); router.push(href); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const items = flat();
    if (active >= 0 && items[active]) return go(items[active]);
    if (q.trim()) go(`/shop?q=${encodeURIComponent(q.trim())}`);
  };
  const flat = () => [
    ...(data?.categories ?? []).map((c) => `/shop?category=${c.slug}`),
    ...(data?.products ?? []).map((p) => `/product/${p.slug}`),
  ];
  const onKey = (e: React.KeyboardEvent) => {
    const n = flat().length;
    if (!n) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % n); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + n) % n); }
  };

  const showPanel = open && debounced.length >= 2;
  const cats = data?.categories ?? [];
  const prods = data?.products ?? [];

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <form onSubmit={submit} role="search" className="flex h-12 items-center gap-2 rounded-full border border-border-strong bg-surface px-4 transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10">
        <Search className="h-[18px] w-[18px] shrink-0 text-text-muted" />
        <input
          value={q} autoFocus={autoFocus} onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)} onKeyDown={onKey} type="search" autoComplete="off" aria-label="Search products"
          placeholder="Search vegan snacks, skincare, home care..."
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-text-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {loading && <Loader2 className="h-4 w-4 animate-spin text-text-muted" />}
        <button type="submit" className="rounded-full bg-primary px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-primary-dark">Search</button>
      </form>

      {showPanel && (
        <div className="anim-pop absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-pop)]">
          {!loading && !cats.length && !prods.length ? (
            <p className="px-5 py-6 text-sm text-text-secondary">No matches for “{debounced}”. Try a different word.</p>
          ) : (
            <div className="max-h-[70vh] overflow-y-auto py-2">
              {cats.map((c, i) => (
                <Link key={c._id} href={`/shop?category=${c.slug}`} onClick={() => { setOpen(false); onDone?.(); }}
                  className={cn("flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-2", active === i && "bg-surface-2")}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light text-primary"><Tag className="h-4 w-4" /></span>
                  <span>Browse <b>{c.name}</b></span>
                </Link>
              ))}
              {prods.map((p, i) => (
                <Link key={p._id} href={`/product/${p.slug}`} onClick={() => { setOpen(false); onDone?.(); }}
                  className={cn("flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2", active === cats.length + i && "bg-surface-2")}>
                  <SmartImage src={p.image} alt={p.name} className="h-11 w-11 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                  <span className="text-sm font-semibold text-primary">{formatINR(p.price)}</span>
                </Link>
              ))}
              <Link href={`/shop?q=${encodeURIComponent(debounced)}`} onClick={() => { setOpen(false); onDone?.(); }} className="mt-1 block border-t border-border px-4 py-3 text-sm font-semibold text-primary hover:bg-surface-2">
                See all results for “{debounced}”
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
