"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Leaf, Utensils } from "lucide-react";
import { cn } from "@/src/lib/cn";
import type { Carousel, Category, Product } from "@/src/lib/types";
import { useLocationStore } from "@/src/store/locationStore";
import Button from "@/src/components/ui/Button";
import { SmartImage } from "@/src/components/ui/Visuals";

function Slider({ slides }: { slides: Carousel[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || slides.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 6500);
    return () => clearInterval(t);
  }, [paused, slides.length]);

  return (
    <section aria-roledescription="carousel" aria-label="Featured" className="container-x pt-5" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative overflow-hidden rounded-[var(--radius-xl)] bg-sidebar">
        {slides.map((s, idx) => (
          <div key={s._id} aria-hidden={idx !== i} className={cn("transition-opacity duration-700", idx === i ? "relative opacity-100" : "pointer-events-none absolute inset-0 opacity-0")}>
            <div className="relative aspect-[4/5] sm:aspect-[16/8] lg:aspect-[16/6.4]">
              <SmartImage src={s.images[0]?.url} alt={s.title} eager={idx === 0} className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b1710]/85 via-[#0b1710]/35 to-transparent sm:bg-gradient-to-r sm:from-[#0b1710]/85 sm:via-[#0b1710]/45 sm:to-transparent" />
              <div className={cn("absolute inset-0 flex flex-col justify-end p-6 sm:justify-center sm:p-12 lg:p-16", idx === i && "anim-hero")}>
                {s.caption && <p className="mb-3 w-fit rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-ink">{s.caption}</p>}
                <h1 className="max-w-2xl text-4xl font-semibold leading-[1.05] text-white sm:text-5xl lg:text-6xl">{s.title}</h1>
                {s.description && <p className="mt-4 max-w-lg text-[15px] text-white/80 sm:text-base">{s.description}</p>}
                {s.link && <div className="mt-7"><Button href={s.link} variant="accent" size="lg">{s.buttonText || "Order now"}<ArrowRight className="h-4 w-4" /></Button></div>}
              </div>
            </div>
          </div>
        ))}
        {slides.length > 1 && (
          <>
            <div className="absolute bottom-5 right-5 hidden items-center gap-2 sm:flex">
              <button aria-label="Previous slide" onClick={() => setI((i - 1 + slides.length) % slides.length)} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/30"><ChevronLeft className="h-5 w-5" /></button>
              <button aria-label="Next slide" onClick={() => setI((i + 1) % slides.length)} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/30"><ChevronRight className="h-5 w-5" /></button>
            </div>
            <div className="absolute bottom-5 left-6 flex gap-2 sm:left-12 lg:left-16">
              {slides.map((s, idx) => <button key={s._id} aria-label={`Go to slide ${idx + 1}`} onClick={() => setI(idx)} className={cn("h-1.5 rounded-full transition-all", idx === i ? "w-8 bg-accent" : "w-3 bg-white/50")} />)}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/** Used until an admin adds carousel slides. Built from live data: the city, kitchen count and real dish photos. */
function FallbackHero({ products, categories, kitchens }: { products: Product[]; categories: Category[]; kitchens: number }) {
  const city = useLocationStore((s) => s.city);
  const pincode = useLocationStore((s) => s.pincode);
  const shots = products.filter((p) => p.images[0]?.url).slice(0, 3);
  return (
    <section className="container-x pt-5">
      <div className="relative overflow-hidden rounded-[var(--radius-xl)] bg-sidebar leaf-pattern">
        <div className="grid items-center gap-10 px-6 py-12 sm:px-12 lg:grid-cols-[1.1fr_1fr] lg:px-16 lg:py-16">
          <div className="anim-hero">
            <p className="flex w-fit items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-ink"><Leaf className="h-3.5 w-3.5" />100% vegan · always</p>
            <h1 className="mt-5 text-5xl font-semibold leading-[1.02] text-white sm:text-6xl lg:text-7xl">Plant-based food, <span className="text-accent">delivered fresh</span>{city ? ` in ${city}` : ""}.</h1>
            <p className="mt-5 max-w-md text-base text-white/75">
              {kitchens > 0 ? `${kitchens} vegan ${kitchens === 1 ? "kitchen delivers" : "kitchens deliver"} to ${pincode}.` : "Restaurants, bakeries, home chefs and daily essentials."} Order in a few taps.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button href="/restaurants" variant="accent" size="lg"><Utensils className="h-4 w-4" />Explore restaurants</Button>
              <Link href="/shop" className="inline-flex h-13 items-center rounded-full border border-white/30 px-7 text-[15px] font-semibold text-white hover:bg-white/10">Browse all dishes</Link>
            </div>
            {!!categories.length && (
              <div className="mt-8 flex flex-wrap gap-2">
                {categories.slice(0, 5).map((c) => <Link key={c._id} href={`/shop?category=${c.slug}`} className="rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-white/20">{c.name}</Link>)}
              </div>
            )}
          </div>
          {!!shots.length && (
            <div className="hidden grid-cols-3 items-end gap-4 lg:grid">
              {shots.map((p, i) => (
                <Link key={p._id} href={`/product/${p.slug}`} className={cn("overflow-hidden rounded-t-[999px] rounded-b-3xl bg-white/10", i === 1 ? "aspect-[3/4.6]" : "aspect-[3/4]")}>
                  <SmartImage src={p.images[0].url} alt={p.name} className="h-full w-full object-cover transition duration-500 hover:scale-105" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Hero({ carousels, products, categories, kitchens }: { carousels: Carousel[]; products: Product[]; categories: Category[]; kitchens: number }) {
  const slides = carousels.filter((c) => c.images?.length);
  return slides.length ? <Slider slides={slides} /> : <FallbackHero products={products} categories={categories} kitchens={kitchens} />;
}
