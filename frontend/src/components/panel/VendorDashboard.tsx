"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Banknote, CheckCircle2, CircleDollarSign, ClipboardCheck, PackageCheck, Timer, Warehouse } from "lucide-react";
import { formatDate, humanize } from "@/src/lib/format";
import { vendor as vendorApi } from "@/src/lib/services";
import { useQuery } from "@/src/hooks/useQuery";
import { useAuthStore } from "@/src/store/authStore";
import Button from "@/src/components/ui/Button";
import { ErrorState, PageLoader, StatusBadge } from "@/src/components/ui/Feedback";
import { AreaChart, BarList, Card, DataTable, PageHeader, StatCard } from "./PanelUI";
import { OrderPipeline, money } from "./DashboardParts";

function ApplicationProgress() {
  const { data } = useQuery(() => vendorApi.application(), []);
  const vendor = useAuthStore((s) => s.vendor);
  const c = data?.completeness;
  const v = data?.vendor;
  const total = 14;
  const done = c ? Math.max(0, total - c.missing.length) : 0;
  return (
    <Card className="mb-8 overflow-hidden" pad={false}>
      <div className="grid gap-0 lg:grid-cols-[1.3fr_1fr]">
        <div className="p-6 sm:p-8">
          <p className="text-xs font-bold text-primary">PARTNER APPLICATION</p>
          <h2 className="mt-2 text-3xl font-semibold">{vendor?.status === "draft" ? "Finish your application to go live" : humanize(vendor?.status ?? "")}</h2>
          <p className="mt-2 text-text-secondary">
            {vendor?.status === "draft" && "Save your progress as a draft anytime. Once submitted, our team reviews it and gets back to you."}
            {vendor?.status === "submitted" && "We have received your application. A reviewer will pick it up shortly."}
            {vendor?.status === "under_review" && "Our team is reviewing your application right now."}
            {vendor?.status === "more_info" && "The review team asked for more information. Please update your application and re-submit."}
            {["rejected", "on_hold", "suspended", "compliance_expired"].includes(vendor?.status ?? "") && (v?.statusReason || "Please contact support for details.")}
            {vendor?.status === "approved" && "You are approved. Complete the checklist below so your kitchen can go live."}
          </p>
          {c && vendor?.status === "draft" && <div className="mt-5"><div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round((done / total) * 100)}%` }} /></div><p className="mt-1.5 text-xs text-text-muted">{c.missing.length ? `${c.missing.length} required details remaining` : "Everything required is filled in"}</p></div>}
          <div className="mt-6"><Button href="/vendor/application">{vendor?.status === "draft" ? "Continue application" : "View application"}<ArrowRight className="h-4 w-4" /></Button></div>
        </div>
        <div className="border-t border-border bg-surface-2/50 p-6 sm:p-8 lg:border-l lg:border-t-0">
          <p className="mb-3 text-sm font-bold">Before you go live</p>
          <ul className="space-y-2.5 text-sm">
            {[["Application approved", vendor?.status === "approved"], ["FSSAI verified", !c?.activationBlockers.length], ["Bank details added", !c?.payoutBlockers.length]].map(([l, ok]) => (
              <li key={String(l)} className="flex items-center gap-2.5">{ok ? <CheckCircle2 className="h-5 w-5 text-success" /> : <span className="h-5 w-5 rounded-full border-2 border-border-strong" />}<span className={ok ? "text-text-secondary line-through" : "font-semibold"}>{String(l)}</span></li>
            ))}
          </ul>
          {c?.activationBlockers.map((b) => <p key={b} className="mt-3 flex gap-2 rounded-xl bg-warning-light p-3 text-xs font-semibold text-warning"><AlertTriangle className="h-4 w-4 shrink-0" />{b}</p>)}
        </div>
      </div>
    </Card>
  );
}

export default function VendorDashboard() {
  const vendor = useAuthStore((s) => s.vendor);
  const { data, error, loading, refetch } = useQuery(() => vendorApi.dashboard(), []);
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;
  const live = vendor?.status === "approved";

  return (
    <>
      <PageHeader title={`Hello${vendor ? `, ${vendor.storeName}` : ""}`} text="Here is how your kitchen is doing in the last 30 days." actions={live && <Button href="/vendor/products/new" size="sm">Add a dish</Button>} />
      {!live || data.wallet.lifetimeEarnings === 0 && data.products.total === 0 ? <ApplicationProgress /> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<CircleDollarSign className="h-5 w-5" />} label="Earnings (30 days)" value={money(data.revenue.earnings)} sub={`${data.revenue.orders} delivered orders`} />
        <StatCard icon={<Banknote className="h-5 w-5" />} label="Available balance" value={money(data.wallet.availableBalance)} sub={`Paid out ${money(data.wallet.paidOut)}`} tone="blue" />
        <StatCard icon={<Timer className="h-5 w-5" />} label="In progress" value={money(data.wallet.pendingEarnings)} sub={`${data.wallet.pendingOrders} open orders`} tone="amber" />
        <StatCard icon={<Warehouse className="h-5 w-5" />} label="Low or out of stock" value={String(data.inventory.lowStock)} sub={`${data.inventory.outOfStock} sold out`} tone="berry" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Earnings"><AreaChart data={data.salesChart} /></Card>
        <Card title="Top dishes"><BarList items={data.topProducts.map((p) => ({ label: p.name, value: p.sales, sub: `${p.quantity} sold` }))} /></Card>
      </div>
      <div className="mt-6"><OrderPipeline counts={data.orders} basePath="/vendor/orders" /></div>

      <div className="mt-6">
        <h2 className="mb-3 text-xl font-semibold">Recent orders</h2>
        <DataTable rows={data.recentOrders} loading={false} empty={<p className="py-10 text-center text-sm text-text-muted">No orders yet. They appear here as soon as customers order.</p>}
          columns={[
            { key: "n", header: "Order", cell: (o) => <Link href={`/vendor/orders/${o._id}`} className="font-bold text-primary hover:underline">{o.orderNumber}</Link> },
            { key: "d", header: "Placed", cell: (o) => formatDate(o.createdAt) },
            { key: "p", header: "Payment", cell: (o) => <StatusBadge status={o.paymentMode} /> },
            { key: "s", header: "Status", cell: (o) => <StatusBadge status={o.orderStatus} /> },
            { key: "t", header: "Total", align: "right", cell: (o) => <b>{money(o.totalAmount)}</b> },
          ]} />
      </div>
      {live && <p className="mt-8 flex items-center gap-2 text-sm text-text-muted"><PackageCheck className="h-4 w-4" />Lifetime earnings {money(data.wallet.lifetimeEarnings)} · <ClipboardCheck className="h-4 w-4" />{data.products.approved} live dishes</p>}
    </>
  );
}
