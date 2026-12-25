import type { Metadata } from "next";
import { Suspense } from "react";
import CheckoutView from "@/src/components/checkout/CheckoutView";
import { PageLoader } from "@/src/components/ui/Feedback";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return <Suspense fallback={<PageLoader />}><CheckoutView /></Suspense>;
}
