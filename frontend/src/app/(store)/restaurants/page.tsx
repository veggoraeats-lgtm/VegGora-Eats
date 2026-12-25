import type { Metadata } from "next";
import RestaurantsView from "@/src/components/restaurant/RestaurantsView";

export const metadata: Metadata = { title: "Vegan restaurants near you" };

export default function RestaurantsPage() {
  return <RestaurantsView />;
}
