import { Suspense } from "react";
import EditProduct from "@/src/components/vendor/EditProduct";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><EditProduct audience="vendor" /></Suspense>;
}
