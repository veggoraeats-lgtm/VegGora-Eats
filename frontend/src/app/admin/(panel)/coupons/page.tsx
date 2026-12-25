import { Suspense } from "react";
import { CouponsAdmin } from "@/src/components/admin/AdminResources";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><CouponsAdmin /></Suspense>;
}
