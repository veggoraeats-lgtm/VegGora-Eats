import { Suspense } from "react";
import { default as NewVendor } from "@/src/components/admin/NewVendor";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><NewVendor /></Suspense>;
}
