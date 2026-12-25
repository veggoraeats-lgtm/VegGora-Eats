import { Suspense } from "react";
import ProductsManager from "@/src/components/vendor/ProductsManager";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><ProductsManager audience="vendor" /></Suspense>;
}
