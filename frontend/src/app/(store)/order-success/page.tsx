import type { Metadata } from "next";
import { Suspense } from "react";
import OrderSuccessView from "@/src/components/checkout/OrderSuccessView";
import { PageLoader } from "@/src/components/ui/Feedback";

export const metadata: Metadata = { title: "Order confirmation" };

export default function OrderSuccessPage() {
  return <Suspense fallback={<PageLoader />}><OrderSuccessView /></Suspense>;
}
