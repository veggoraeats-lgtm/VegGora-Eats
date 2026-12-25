"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Hourglass } from "lucide-react";
import { formatINR } from "@/src/lib/format";
import { orders } from "@/src/lib/services";
import { useQuery } from "@/src/hooks/useQuery";
import Button from "@/src/components/ui/Button";
import { PageLoader, StatusBadge } from "@/src/components/ui/Feedback";
import { SmartImage } from "@/src/components/ui/Visuals";
import type { Order } from "@/src/lib/types";

export default function OrderSuccessView() {
  const sp = useSearchParams();
  const ids = (sp.get("ids") ?? "").split(",").filter(Boolean);
  const state = sp.get("state");
  const { data, loading } = useQuery(async () => Promise.all(ids.map((id) => orders.get(id).then((r) => r.order))), [ids.join(",")], { enabled: ids.length > 0 });

  if (loading && !data) return <PageLoader label="Confirming your order" />;
  const list: Order[] = data ?? [];
  const unpaid = state === "unpaid" || list.some((o) => o.paymentMode === "ONLINE" && o.paymentStatus === "pending");
  const Icon = unpaid ? Hourglass : state === "verify-failed" ? Clock : CheckCircle2;

  return (
    <div className="container-x max-w-3xl py-12 sm:py-16">
      <div className="text-center">
        <span className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${unpaid ? "bg-warning-light text-warning" : "bg-success-light text-success"}`}><Icon className="h-10 w-10" /></span>
        <h1 className="mt-6 text-4xl font-semibold sm:text-5xl">{unpaid ? "Payment pending" : "Thank you, order placed"}</h1>
        <p className="mx-auto mt-3 max-w-md text-text-secondary">
          {unpaid ? "We are holding your items. Complete the payment from My orders before the window closes." : state === "verify-failed" ? "We could not confirm the payment yet. If money was deducted it will be refunded automatically." : "We have sent the details to your email. Each seller ships separately, so you may receive more than one parcel."}
        </p>
      </div>
      <ul className="mt-10 space-y-4">
        {list.map((o) => (
          <li key={o._id} className="rounded-[var(--radius-lg)] border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-bold">{o.orderNumber}</p><p className="text-sm text-text-muted">Sold by {typeof o.vendor === "string" ? "seller" : o.vendor.storeName}</p></div>
              <div className="flex items-center gap-2"><StatusBadge status={o.paymentMode} /><StatusBadge status={o.paymentStatus} /></div>
            </div>
            <div className="mt-4 flex items-center gap-2">{o.items.slice(0, 5).map((i) => <span key={i._id} className="h-14 w-12 overflow-hidden rounded-lg bg-surface-2"><SmartImage src={i.image} alt={i.name} className="h-full w-full object-cover" /></span>)}<span className="ml-auto text-lg font-bold">{formatINR(o.totalAmount)}</span></div>
            <Link href={`/account/orders/${o._id}`} className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">{unpaid ? "Pay now" : "View order and tracking"}</Link>
          </li>
        ))}
      </ul>
      <div className="mt-10 flex flex-wrap justify-center gap-3"><Button href="/shop">Continue shopping</Button><Button href="/account/orders" variant="outline">My orders</Button></div>
    </div>
  );
}
