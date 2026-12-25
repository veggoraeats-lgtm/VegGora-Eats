"use client";

import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { useLocationStore } from "@/src/store/locationStore";
import Button from "@/src/components/ui/Button";

export default function UnserviceableView({ compact }: { compact?: boolean }) {
  const { pincode, city, openPopup } = useLocationStore();
  return (
    <div className={`container-x flex flex-col items-center text-center ${compact ? "py-14" : "py-24"}`}>
      <span className="flex h-24 w-24 items-center justify-center rounded-full bg-warning-light text-warning"><MapPinOff className="h-11 w-11" /></span>
      <h1 className="mt-7 text-4xl font-semibold sm:text-5xl">This service is not available for this location</h1>
      <p className="mt-3 max-w-lg text-text-secondary">
        No kitchens deliver to {city ? `${city} ` : ""}{pincode} yet. We are adding new restaurants every week. Try another pincode, or tell us who we should invite.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button size="lg" onClick={openPopup}>Change pincode</Button>
        <Button size="lg" variant="outline" href="/become-a-vendor">I own a vegan kitchen</Button>
      </div>
      <Link href="/contact" className="mt-6 text-sm font-semibold text-primary hover:underline">Suggest a restaurant for my area</Link>
    </div>
  );
}
