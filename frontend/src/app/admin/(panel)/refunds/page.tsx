import { Suspense } from "react";
import { RefundsView } from "@/src/components/admin/AdminScreens";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><RefundsView /></Suspense>;
}
