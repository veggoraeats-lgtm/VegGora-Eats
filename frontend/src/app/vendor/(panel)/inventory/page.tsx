import { Suspense } from "react";
import { InventoryView } from "@/src/components/vendor/VendorScreens";
import { PageLoader } from "@/src/components/ui/Feedback";

export default function Page() {
  return <Suspense fallback={<PageLoader />}><InventoryView /></Suspense>;
}
