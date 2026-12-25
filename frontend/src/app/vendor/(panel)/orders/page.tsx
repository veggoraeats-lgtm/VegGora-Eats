import { Suspense } from "react";
import OrdersListPage from "@/src/components/orders/OrdersListPage";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><OrdersListPage audience="vendor" /></Suspense>;
}
