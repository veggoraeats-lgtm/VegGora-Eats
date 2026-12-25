"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { catalog } from "@/src/lib/services";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useQuery } from "@/src/hooks/useQuery";
import { useLocationStore } from "@/src/store/locationStore";
import { EmptyState, ErrorState } from "@/src/components/ui/Feedback";
import { Select } from "@/src/components/ui/Field";
import Pagination from "@/src/components/ui/Pagination";
import UnserviceableView from "@/src/components/location/UnserviceableView";
import RestaurantCard, { RestaurantCardSkeleton } from "./RestaurantCard";

const TYPES = [["", "All"], ["restaurant", "Restaurants"], ["cafe", "Cafés"], ["bakery", "Bakeries"], ["home_chef", "Home chefs"], ["cloud_kitchen", "Cloud kitchens"], ["daily_essentials", "Daily essentials"]] as const;

export default function RestaurantsView() {
  const hydrated = useLocationStore((s) => s.hasHydrated);
  const pincode = useLocationStore((s) => s.pincode);
  const city = useLocationStore((s) => s.city);
  const [q, setQ] = useState("");
  const [activity, setActivity] = useState("");
  const [sort, setSort] = useState("distance");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const dq = useDebounce(q.trim(), 300);

  const { data, error, loading, refetch } = useQuery(
    () => catalog.restaurants({ q: dq, activity, sort, open: open || undefined, page, limit: 12 }),
    [pincode, dq, activity, sort, open, page], { enabled: hydrated && !!pincode }
  );

  if (hydrated && pincode && data?.serviceable === false) return <UnserviceableView />;
  return (
    <div className="container-x py-8 sm:py-10">
      <h1 className="text-4xl font-semibold sm:text-5xl">{city ? `Kitchens in ${city}` : "Kitchens near you"}</h1>
      <p className="mt-1.5 text-text-secondary">{data ? `${data.pagination.total} delivering to ${pincode}` : "Finding kitchens near you"}</p>

      <div className="mt-7 flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex h-12 flex-1 items-center gap-2 rounded-full border border-border-strong bg-surface px-4 focus-within:border-primary">
          <Search className="h-[18px] w-[18px] text-text-muted" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search kitchens or cuisines" aria-label="Search restaurants" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => { setOpen((v) => !v); setPage(1); }} aria-pressed={open} className={cn("h-12 rounded-full border px-5 text-sm font-semibold transition", open ? "border-primary bg-primary text-white" : "border-border-strong bg-surface hover:border-primary")}>Open now</button>
          <Select aria-label="Sort" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="h-12 w-auto rounded-full text-sm font-semibold">
            <option value="distance">Nearest first</option><option value="rating">Top rated</option><option value="eta">Fastest delivery</option>
          </Select>
        </div>
      </div>
      <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {TYPES.map(([v, l]) => (
          <button key={v} onClick={() => { setActivity(v); setPage(1); }} aria-pressed={activity === v}
            className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition", activity === v ? "bg-foreground text-white" : "bg-surface-2 text-text-secondary hover:bg-surface-3")}>{l}</button>
        ))}
      </div>

      <div className="mt-10">
        {error && !data ? <ErrorState message={error} onRetry={refetch} /> : (loading && !data) || !hydrated ? (
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <RestaurantCardSkeleton key={i} />)}</div>
        ) : !data?.items.length ? (
          <EmptyState title="No kitchens match" text="Try a different filter or search." />
        ) : (
          <div className={cn("grid gap-x-6 gap-y-10 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", loading && "opacity-50")}>
            {data.items.map((r) => <RestaurantCard key={r._id} r={r} />)}
          </div>
        )}
        <Pagination className="mt-12" pagination={data?.pagination} onChange={setPage} />
      </div>
    </div>
  );
}
