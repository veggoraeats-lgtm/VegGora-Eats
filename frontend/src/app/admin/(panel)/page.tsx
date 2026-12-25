import { Suspense } from "react";
import { AdminDashboard } from "@/src/components/admin/AdminScreens";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><AdminDashboard /></Suspense>;
}
