"use client";

import { useSearchParams } from "next/navigation";
import OrdersList from "./OrdersList";

export default function OrdersListPage({ audience }: { audience: "vendor" | "admin" }) {
  const status = useSearchParams().get("status") ?? undefined;
  return <OrdersList audience={audience} initialStatus={status} key={status} />;
}
