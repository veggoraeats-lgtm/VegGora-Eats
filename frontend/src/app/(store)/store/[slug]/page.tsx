import { Suspense } from "react";
import { StoreView } from "@/src/components/product/StoreViews";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><StoreView /></Suspense>;
}
