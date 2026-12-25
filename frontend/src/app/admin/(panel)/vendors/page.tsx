import { Suspense } from "react";
import { VendorsList } from "@/src/components/admin/AdminVendors";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><VendorsList /></Suspense>;
}
