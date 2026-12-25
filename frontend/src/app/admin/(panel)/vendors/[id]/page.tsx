import { Suspense } from "react";
import { VendorReview } from "@/src/components/admin/AdminVendors";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><VendorReview /></Suspense>;
}
