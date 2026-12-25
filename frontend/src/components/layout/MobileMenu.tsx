"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/src/lib/cn";
import Modal from "@/src/components/ui/Modal";
import Logo from "@/src/components/ui/Logo";
import SearchBox from "./SearchBox";
import { useCategories } from "@/src/hooks/useSiteData";

export default function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { categories } = useCategories();
  const [expanded, setExpanded] = useState<string | null>(null);
  const link = "block rounded-xl px-3 py-3 text-[15px] font-semibold hover:bg-surface-2";
  return (
    <Modal open={open} onClose={onClose} side="left">
      <div className="-mt-2 flex items-center justify-between pb-4"><Logo /></div>
      <SearchBox onDone={onClose} />
      <nav className="mt-5" aria-label="Mobile">
        <p className="px-3 pb-1 text-xs font-bold text-text-muted">Categories</p>
        {categories.map((c) => (
          <div key={c._id}>
            <div className="flex items-center">
              <Link href={`/shop?category=${c.slug}`} onClick={onClose} className={cn(link, "flex-1")}>{c.name}</Link>
              {!!c.subCategories?.length && (
                <button onClick={() => setExpanded(expanded === c._id ? null : c._id)} aria-label={`Show ${c.name} sub-categories`} className="rounded-full p-3 hover:bg-surface-2">
                  <ChevronDown className={cn("h-4 w-4 transition", expanded === c._id && "rotate-180")} />
                </button>
              )}
            </div>
            {expanded === c._id && (
              <div className="mb-1 ml-3 border-l border-border pl-3">
                {c.subCategories?.map((s) => (
                  <Link key={s._id} href={`/shop?category=${c.slug}&subCategory=${s.slug}`} onClick={onClose} className="block rounded-lg px-3 py-2 text-sm text-text-secondary hover:bg-surface-2">{s.name}</Link>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="my-3 border-t border-border" />
        <Link href="/shop?sort=newest" onClick={onClose} className={link}>New arrivals</Link>
        <Link href="/restaurants" onClick={onClose} className={link}>Restaurants</Link>
        <Link href="/become-a-vendor" onClick={onClose} className={link}>Partner with us</Link>
        <Link href="/contact" onClick={onClose} className={link}>Contact us</Link>
      </nav>
    </Modal>
  );
}
