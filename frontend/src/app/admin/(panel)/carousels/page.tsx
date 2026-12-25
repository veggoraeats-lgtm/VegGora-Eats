import { Suspense } from "react";
import { CarouselsAdmin } from "@/src/components/admin/AdminResources";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><CarouselsAdmin /></Suspense>;
}
