import { Suspense } from "react";
import RoleGuard from "@/src/components/account/RoleGuard";
import VendorShell from "@/src/components/panel/VendorShell";

export default function VendorPanelLayout({ children }: { children: React.ReactNode }) {
  return <Suspense><RoleGuard allow={["vendor"]}><VendorShell>{children}</VendorShell></RoleGuard></Suspense>;
}
