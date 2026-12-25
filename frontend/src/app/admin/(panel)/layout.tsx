import { Suspense } from "react";
import RoleGuard from "@/src/components/account/RoleGuard";
import AdminShell from "@/src/components/panel/AdminShell";

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return <Suspense><RoleGuard allow={["admin"]} loginPath="/admin/login"><AdminShell>{children}</AdminShell></RoleGuard></Suspense>;
}
