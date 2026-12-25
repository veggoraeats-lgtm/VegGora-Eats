import { Suspense } from "react";
import { AccountLayout } from "@/src/components/account/AccountViews";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense><AccountLayout>{children}</AccountLayout></Suspense>;
}
