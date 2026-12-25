"use client";

import { ChevronDown, MapPin } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { useHydrated } from "@/src/hooks/useHydrated";
import { useLocationStore } from "@/src/store/locationStore";

export default function LocationChip({ className }: { className?: string }) {
  const hydrated = useHydrated();
  const { pincode, city, serviceable, openPopup } = useLocationStore();
  const set = hydrated && pincode;
  return (
    <button onClick={openPopup} aria-label="Change delivery location"
      className={cn("group flex max-w-[210px] items-center gap-2 rounded-full border border-border-strong bg-surface px-3.5 py-2 text-left transition hover:border-primary", className)}>
      <MapPin className={cn("h-[18px] w-[18px] shrink-0", set && serviceable === false ? "text-warning" : "text-primary")} />
      <span className="min-w-0 leading-tight">
        <span className="block text-[10px] font-bold text-text-muted">DELIVER TO</span>
        <span className="block truncate text-[13px] font-bold">{set ? `${city ? `${city} · ` : ""}${pincode}` : "Set location"}</span>
      </span>
      <ChevronDown className="h-4 w-4 shrink-0 text-text-muted transition group-hover:text-primary" />
    </button>
  );
}
