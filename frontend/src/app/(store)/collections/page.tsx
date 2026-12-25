import { Suspense } from "react";
import { CollectionsIndexView } from "@/src/components/product/StoreViews";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><CollectionsIndexView /></Suspense>;
}
