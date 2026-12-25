"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Heart, LayoutGrid, Menu, ShoppingBag } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { catalog } from "@/src/lib/services";
import { useCategories } from "@/src/hooks/useSiteData";
import { useClickOutside } from "@/src/hooks/useClickOutside";
import { useHydrated } from "@/src/hooks/useHydrated";
import { selectCartCount, useCartStore } from "@/src/store/cartStore";
import { useWishlistStore } from "@/src/store/wishlistStore";
import { useUiStore } from "@/src/store/uiStore";
import Logo from "@/src/components/ui/Logo";
import { SmartImage } from "@/src/components/ui/Visuals";
import SearchBox from "./SearchBox";
import AccountMenu from "./AccountMenu";
import MobileMenu from "./MobileMenu";
import LocationChip from "@/src/components/location/LocationChip";

function Announcement() {
  const [text, setText] = useState<{ title: string; link?: string } | null>(null);
  useEffect(() => {
    catalog.banners("announcement").then((b) => b[0] && setText({ title: b[0].title, link: b[0].link })).catch(() => {});
  }, []);
  if (!text) return null;
  const inner = <p className="container-x py-2 text-center text-[13px] font-medium">{text.title}</p>;
  return <div className="bg-primary text-white">{text.link ? <Link href={text.link}>{inner}</Link> : inner}</div>;
}

function IconLink({ href, label, count, children }: { href: string; label: string; count?: number; children: React.ReactNode }) {
  return (
    <Link href={href} aria-label={label} className="relative rounded-full p-2.5 transition hover:bg-surface-2">
      {children}
      {!!count && <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-berry px-1 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

export default function Header() {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const { categories } = useCategories();
  const cartCount = useCartStore(selectCartCount);
  const wishCount = useWishlistStore((s) => s.ids.length);
  const setCartOpen = useUiStore((s) => s.setCartOpen);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mega, setMega] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const megaRef = useRef<HTMLDivElement>(null);
  useClickOutside(megaRef, () => setMega(false), mega);

  useEffect(() => { setMega(false); setMenuOpen(false); }, [pathname]);
  const activeCat = categories.find((c) => c._id === (hovered ?? categories[0]?._id));

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-xl">
      <Announcement />
      <div className="container-x flex h-[var(--header-height)] items-center gap-3 lg:gap-6">
        <button className="rounded-full p-2.5 hover:bg-surface-2 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu className="h-6 w-6" /></button>
        <Logo className="shrink-0" />
        <LocationChip className="hidden lg:flex" />
        <SearchBox className="mx-auto hidden w-full max-w-xl md:block" />
        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <IconLink href="/wishlist" label="Wishlist" count={hydrated ? wishCount : 0}><Heart className="h-5 w-5" /></IconLink>
          <button onClick={() => setCartOpen(true)} aria-label={`Cart, ${hydrated ? cartCount : 0} items`} className="relative rounded-full p-2.5 transition hover:bg-surface-2">
            <ShoppingBag className="h-5 w-5" />
            {hydrated && cartCount > 0 && <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">{cartCount > 99 ? "99+" : cartCount}</span>}
          </button>
          <AccountMenu />
        </div>
      </div>
      <div className="container-x flex items-center gap-2 pb-3 md:hidden"><LocationChip className="shrink-0" /><SearchBox className="min-w-0 flex-1" /></div>

      <nav ref={megaRef} aria-label="Primary" className="relative hidden border-t border-border/70 lg:block">
        <div className="container-x flex h-12 items-center gap-1">
          <button onClick={() => setMega((v) => !v)} aria-expanded={mega}
            className={cn("mr-2 flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition", mega ? "bg-primary text-white" : "bg-primary-light text-primary hover:bg-primary hover:text-white")}>
            <LayoutGrid className="h-4 w-4" /> All categories <ChevronDown className={cn("h-4 w-4 transition", mega && "rotate-180")} />
          </button>
          {categories.slice(0, 6).map((c) => (
            <Link key={c._id} href={`/shop?category=${c.slug}`} className="rounded-full px-3.5 py-1.5 text-sm font-medium text-text-secondary transition hover:bg-surface-2 hover:text-foreground">{c.name}</Link>
          ))}
          <div className="ml-auto flex items-center gap-1 text-sm font-medium">
            <Link href="/shop?sort=newest" className="rounded-full px-3.5 py-1.5 text-text-secondary hover:bg-surface-2 hover:text-foreground">New arrivals</Link>
            <Link href="/restaurants" className="rounded-full px-3.5 py-1.5 text-text-secondary hover:bg-surface-2 hover:text-foreground">Restaurants</Link>
            <Link href="/become-a-vendor" className="rounded-full px-3.5 py-1.5 font-semibold text-berry hover:bg-berry-light">Partner with us</Link>
          </div>
        </div>

        {mega && !!categories.length && (
          <div className="anim-pop absolute inset-x-0 top-full z-40 border-b border-border bg-surface shadow-[var(--shadow-pop)]">
            <div className="container-x grid grid-cols-[260px_1fr] gap-8 py-6">
              <ul className="space-y-0.5 border-r border-border pr-4">
                {categories.map((c) => (
                  <li key={c._id}>
                    <Link href={`/shop?category=${c.slug}`} onMouseEnter={() => setHovered(c._id)} onFocus={() => setHovered(c._id)}
                      className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition", activeCat?._id === c._id ? "bg-primary-light text-primary" : "hover:bg-surface-2")}>
                      <SmartImage src={c.image?.url} alt="" fallbackLabel={c.name} className="h-8 w-8 rounded-lg object-cover text-sm" />
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
              {activeCat && (
                <div>
                  <div className="mb-4 flex items-baseline justify-between">
                    <h3 className="text-2xl font-semibold">{activeCat.name}</h3>
                    <Link href={`/shop?category=${activeCat.slug}`} className="text-sm font-semibold text-primary">Shop all {activeCat.name}</Link>
                  </div>
                  {activeCat.subCategories?.length ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1 lg:grid-cols-3">
                      {activeCat.subCategories.map((s) => (
                        <Link key={s._id} href={`/shop?category=${activeCat.slug}&subCategory=${s.slug}`} className="rounded-lg px-3 py-2 text-sm text-text-secondary transition hover:bg-surface-2 hover:text-foreground">{s.name}</Link>
                      ))}
                    </div>
                  ) : <p className="text-sm text-text-muted">Sub-categories are coming soon.</p>}
                </div>
              )}
            </div>
          </div>
        )}
      </nav>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  );
}
