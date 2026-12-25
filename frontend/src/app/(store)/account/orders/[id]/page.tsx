import { Suspense } from "react";
import OrderDetailView from "@/src/components/orders/OrderDetailView";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><OrderDetailView audience="customer" /></Suspense>;
}
