"use client";

import Link from "next/link";
import { ArrowRight, ChefHat } from "lucide-react";
import { catalog } from "@/src/lib/services";
import { useQuery } from "@/src/hooks/useQuery";
import { useLocationStore } from "@/src/store/locationStore";
import SectionHeading from "@/src/components/ui/SectionHeading";
import Button from "@/src/components/ui/Button";
import { EmptyState, ErrorState, Skeleton } from "@/src/components/ui/Feedback";
import { SmartImage } from "@/src/components/ui/Visuals";
import ProductRail from "@/src/components/product/ProductRail";
import { ProductCardSkeleton } from "@/src/components/product/ProductCard";
import RestaurantCard, { RestaurantCardSkeleton } from "@/src/components/restaurant/RestaurantCard";
import UnserviceableView from "@/src/components/location/UnserviceableView";
import Hero from "./Hero";

function HomeSkeleton() {
  return (
    <div className="container-x space-y-12 pt-5">
      <Skeleton className="aspect-[16/6.4] w-full rounded-[var(--radius-xl)]" />
      <div className="flex gap-6 overflow-hidden">{Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-28 w-28 shrink-0 rounded-full" />)}</div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <RestaurantCardSkeleton key={i} />)}</div>
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)}</div>
    </div>
  );
}

export default function HomeView() {
  const hydrated = useLocationStore((s) => s.hasHydrated);
  const pincode = useLocationStore((s) => s.pincode);
  const city = useLocationStore((s) => s.city);
  const { data, error, loading, refetch } = useQuery(() => catalog.home(), [pincode], { enabled: hydrated && !!pincode });

  if (!hydrated || !pincode || (loading && !data)) return <HomeSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.serviceable === false) return <UnserviceableView />;

  const { carousels, categories, banners, collections, restaurants, newArrivals, bestSellers, topRated } = data;
  const promos = banners.filter((b) => b.isActive && b.position !== "announcement").slice(0, 3);

  return (
    <div className="space-y-20 pb-4">
      <Hero carousels={carousels} products={[...bestSellers, ...newArrivals]} categories={categories} kitchens={restaurants.length} />

      {!!categories.length && (
        <section className="container-x" aria-label="What is on your mind">
          <SectionHeading title="What’s on your mind?" href="/shop" linkLabel="All dishes" />
          <div className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:gap-8 sm:px-6 lg:mx-0 lg:px-0">
            {categories.map((c) => (
              <Link key={c._id} href={`/shop?category=${c.slug}`} className="group flex w-24 shrink-0 flex-col items-center gap-3 sm:w-32">
                <span className="block h-24 w-24 overflow-hidden rounded-full border-2 border-transparent bg-surface-2 ring-1 ring-border transition group-hover:border-primary sm:h-32 sm:w-32">
                  <SmartImage src={c.image?.url} alt={c.name} fallbackLabel={c.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                </span>
                <span className="text-center text-sm font-semibold group-hover:text-primary">{c.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!!restaurants.length && (
        <section className="container-x" aria-label="Restaurants near you">
          <SectionHeading title={city ? `Kitchens near you in ${city}` : "Kitchens near you"} text="Sorted by distance from your pincode." href="/restaurants" linkLabel="See all" />
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {restaurants.slice(0, 8).map((r) => <RestaurantCard key={r._id} r={r} />)}
          </div>
        </section>
      )}

      {!!promos.length && (
        <section className="container-x grid gap-5 md:grid-cols-3" aria-label="Offers">
          {promos.map((b, i) => (
            <Link key={b._id} href={b.link || "/shop"} className={`group relative isolate flex min-h-[260px] overflow-hidden rounded-[var(--radius-lg)] bg-sidebar ${i === 0 && promos.length === 3 ? "md:col-span-2" : ""}`}>
              <SmartImage src={b.image.url} alt={b.title} className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b1710]/80 via-[#0b1710]/20 to-transparent" />
              <div className="mt-auto p-6 text-white">
                {b.subtitle && <p className="mb-1 text-xs font-bold text-accent">{b.subtitle}</p>}
                <h3 className="text-2xl font-semibold">{b.title}</h3>
                {b.description && <p className="mt-1 line-clamp-2 max-w-sm text-sm text-white/80">{b.description}</p>}
                <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold">{b.buttonText || "Order now"}<ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
              </div>
            </Link>
          ))}
        </section>
      )}

      {!!bestSellers.length && (
        <section className="container-x" aria-label="Popular dishes">
          <SectionHeading title="Most loved dishes" text="What your neighbours keep ordering." href="/shop?sort=popular" />
          <ProductRail products={bestSellers} />
        </section>
      )}

      {!!collections.length && (
        <section className="container-x" aria-label="Collections">
          <SectionHeading title="Curated for you" href="/collections" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {collections.slice(0, 3).map((c) => (
              <Link key={c._id} href={`/collections/${c.slug}`} className="group relative isolate flex aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] bg-primary-dark">
                <SmartImage src={c.image?.url} alt={c.name} fallbackLabel={c.name} className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b1710]/85 to-transparent" />
                <div className="mt-auto p-6 text-white"><h3 className="text-2xl font-semibold">{c.name}</h3>{c.description && <p className="mt-1 line-clamp-1 text-sm text-white/75">{c.description}</p>}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!!newArrivals.length && (
        <section className="container-x" aria-label="New dishes">
          <SectionHeading title="Fresh on the menu" text="Just added by kitchens around you." href="/shop?sort=newest" />
          <ProductRail products={newArrivals} />
        </section>
      )}

      {!!topRated.length && (
        <section className="container-x" aria-label="Top rated">
          <SectionHeading title="Rated 4 stars and above" href="/shop?sort=rating" />
          <ProductRail products={topRated} />
        </section>
      )}

      {!restaurants.length && !bestSellers.length && !newArrivals.length && (
        <EmptyState title="Menus are being prepared" text="Kitchens near you are setting up. Check back very soon." />
      )}

      <section className="container-x">
        <div className="relative overflow-hidden rounded-[var(--radius-xl)] bg-primary px-6 py-12 text-white leaf-pattern sm:px-14 sm:py-16">
          <div className="max-w-xl">
            <ChefHat className="mb-4 h-9 w-9 text-accent" />
            <h2 className="text-4xl font-semibold sm:text-5xl">Run a vegan kitchen? Partner with Veggora.</h2>
            <p className="mt-3 text-white/80">Restaurants, cafés, bakeries, home chefs and cloud kitchens. Register once, set your delivery area and start taking orders.</p>
            <div className="mt-7"><Button href="/become-a-vendor" variant="accent" size="lg">Register your kitchen<ArrowRight className="h-4 w-4" /></Button></div>
          </div>
        </div>
      </section>
    </div>
  );
}
