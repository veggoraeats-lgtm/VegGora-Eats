import { Suspense } from "react";
import { CollectionView } from "@/src/components/product/StoreViews";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><CollectionView /></Suspense>;
}
