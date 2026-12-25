import { Suspense } from "react";
import { CategoriesAdmin } from "@/src/components/admin/AdminResources";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><CategoriesAdmin /></Suspense>;
}
