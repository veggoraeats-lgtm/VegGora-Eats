import type { Metadata } from "next";
import { Suspense } from "react";
import ShopView from "@/src/components/product/ShopView";
import { PageLoader } from "@/src/components/ui/Feedback";

export const metadata: Metadata = { title: "Shop vegan products" };

export default function ShopPage() {
  return <Suspense fallback={<PageLoader label="Loading shop" />}><ShopView /></Suspense>;
}
