"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { formatDateTime, formatINR } from "@/src/lib/format";
import { admin, vendor as vendorApi } from "@/src/lib/services";
import type { Order } from "@/src/lib/types";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useQuery } from "@/src/hooks/useQuery";
import { StatusBadge } from "@/src/components/ui/Feedback";
import { DataTable, PageHeader, Tabs } from "@/src/components/panel/PanelUI";
import { OrderStatusBadge } from "./OrderParts";

type Tab = "" | "pending" | "processing" | "packed" | "shipped" | "out_for_delivery" | "delivered" | "cancelled";
const TABS: { value: Tab; label: string }[] = [
  { value: "", label: "All" }, { value: "pending", label: "New" }, { value: "processing", label: "Preparing" }, { value: "packed", label: "Ready" },
  { value: "shipped", label: "On the way" }, { value: "out_for_delivery", label: "Out for delivery" }, { value: "delivered", label: "Delivered" }, { value: "cancelled", label: "Cancelled" },
];

export default function OrdersList({ audience, initialStatus }: { audience: "vendor" | "admin"; initialStatus?: string }) {
  const [tab, setTab] = useState<Tab>((initialStatus as Tab) || "");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounce(q.trim(), 300);
  const { data, loading } = useQuery(() => (audience === "admin" ? admin : vendorApi).orders({ status: tab || undefined, q: dq || undefined, page, limit: 15 }), [audience, tab, dq, page], { refetchInterval: 30000 });
  const base = `/${audience}/orders`;

  return (
    <>
      <PageHeader title="Orders" text={audience === "vendor" ? "New orders appear here instantly. Accept and move them along as you cook." : "Every order across all kitchens."} />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs<Tab> tabs={TABS} value={tab} onChange={(t) => { setTab(t); setPage(1); }} />
        <div className="flex h-10 w-full items-center gap-2 rounded-full border border-border-strong bg-surface px-3.5 lg:w-64"><Search className="h-4 w-4 text-text-muted" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Order number" aria-label="Search orders" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></div>
      </div>
      <DataTable<Order> loading={loading} rows={data?.items} pagination={data?.pagination} onPage={setPage} rowKey={(o) => o._id}
        empty={<p className="py-14 text-center text-sm text-text-muted">No orders in this view.</p>}
        columns={[
          { key: "n", header: "Order", cell: (o) => <Link href={`${base}/${o._id}`} className="font-bold text-primary hover:underline">{o.orderNumber}</Link> },
          { key: "d", header: "Placed", cell: (o) => <span className="whitespace-nowrap text-text-secondary">{formatDateTime(o.createdAt)}</span> },
          { key: "c", header: audience === "admin" ? "Customer / kitchen" : "Customer", cell: (o) => <div><p className="font-semibold">{typeof o.customer === "string" ? "" : o.customer.name}</p>{audience === "admin" && <p className="text-xs text-text-muted">{typeof o.vendor === "string" ? "" : o.vendor.storeName}</p>}</div> },
          { key: "i", header: "Items", cell: (o) => `${o.items.filter((i) => i.status === "active").length}` },
          { key: "p", header: "Payment", cell: (o) => <div className="flex flex-col items-start gap-1"><StatusBadge status={o.paymentMode} /><StatusBadge status={o.paymentStatus} /></div> },
          { key: "s", header: "Status", cell: (o) => <OrderStatusBadge status={o.orderStatus} /> },
          { key: "t", header: audience === "vendor" ? "You earn" : "Total", align: "right", cell: (o) => <b>{formatINR(audience === "vendor" ? o.vendorEarning : o.totalAmount)}</b> },
        ]} />
    </>
  );
}
