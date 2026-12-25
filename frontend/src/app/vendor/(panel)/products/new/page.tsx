import { Suspense } from "react";
import ProductForm from "@/src/components/vendor/ProductForm";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><ProductForm audience="vendor" /></Suspense>;
}
