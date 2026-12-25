"use client";

import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Product } from "@/src/lib/types";
import ProductCard from "./ProductCard";

/** Horizontally scrolling product row with arrow controls. */
export default function ProductRail({ products }: { products: Product[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  if (!products.length) return null;
  return (
    <div className="group/rail relative">
      <div ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:gap-5 sm:px-6 lg:mx-0 lg:px-0">
        {products.map((p) => <ProductCard key={p._id} product={p} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23.4%] xl:w-[19%]" />)}
      </div>
      {(["l", "r"] as const).map((side) => (
        <button key={side} onClick={() => scroll(side === "l" ? -1 : 1)} aria-label={side === "l" ? "Scroll left" : "Scroll right"}
          className={`absolute top-[38%] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[var(--shadow-pop)] transition hover:bg-primary hover:text-white lg:flex ${side === "l" ? "-left-5" : "-right-5"}`}>
          {side === "l" ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
        </button>
      ))}
    </div>
  );
}
