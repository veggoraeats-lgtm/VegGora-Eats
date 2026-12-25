import { Suspense } from "react";
import ProductView from "@/src/components/product/ProductView";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function ProductPage() {
  return <Suspense fallback={<PageLoader />}><ProductView /></Suspense>;
}
