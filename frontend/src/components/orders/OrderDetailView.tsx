"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CreditCard, MapPin, Phone, Store } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { formatDateTime, formatINR } from "@/src/lib/format";
import { openRazorpay } from "@/src/lib/razorpay";
import { admin, orders as customerOrders, vendor as vendorApi } from "@/src/lib/services";
import type { Order } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import { useAuthStore } from "@/src/store/authStore";
import Button from "@/src/components/ui/Button";
import { ErrorState, PageLoader, StatusBadge } from "@/src/components/ui/Feedback";
import { SmartImage } from "@/src/components/ui/Visuals";
import { Card } from "@/src/components/panel/PanelUI";
import { CUSTOMER_CANCELLABLE, CancelModal, NEXT_STATUSES, OrderStatusBadge, ProgressBar, SELLER_CANCELLABLE, StatusModal, Timeline } from "./OrderParts";

type Audience = "customer" | "vendor" | "admin";

export default function OrderDetailView({ audience }: { audience: Audience }) {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const api = audience === "admin" ? admin : audience === "vendor" ? vendorApi : null;
  const { data, error, loading, refetch } = useQuery(() => (api ? api.order(id) : customerOrders.get(id)), [id, audience]);
  const [modal, setModal] = useState<"cancel" | "status" | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error ?? "Order not found"} onRetry={refetch} />;
  const { order, refunds } = data;
  const back = audience === "customer" ? "/account/orders" : `/${audience}/orders`;
  const seller = audience !== "customer";
  const vendorName = typeof order.vendor === "string" ? "" : order.vendor.storeName;
  const customer = typeof order.customer === "string" ? null : order.customer;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); setModal(null); await refetch(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const canCancel = (seller ? SELLER_CANCELLABLE : CUSTOMER_CANCELLABLE).includes(order.orderStatus) && order.items.some((i) => i.status === "active");
  const canAdvance = seller && NEXT_STATUSES[order.orderStatus].length > 0;
  const unpaid = audience === "customer" && order.paymentMode === "ONLINE" && order.paymentStatus === "pending" && order.orderStatus === "pending";

  const payNow = async () => {
    setBusy(true);
    try {
      const p = await customerOrders.paymentDetails(order.checkoutId);
      await openRazorpay({
        key: p.key, amount: p.amount, currency: p.currency, order_id: p.razorpayOrderId, prefill: { name: user?.name, email: user?.email, contact: user?.mobile },
        handler: async (r) => { try { await customerOrders.verifyPayment(r); toast.success("Payment successful"); await refetch(); } catch (e) { toast.error(errorMessage(e)); } },
        onFailed: (m) => toast.error(m),
      });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  const cancel = (b: { itemIds?: string[]; reason: string }) => act(() => (api ? api.cancelOrder(order._id, { reason: b.reason, itemIds: b.itemIds }) : customerOrders.cancel(order._id, b)), "Cancelled");
  const row = (l: string, v: string, cls = "") => <div className={`flex justify-between gap-4 ${cls}`}><dt className="text-text-secondary">{l}</dt><dd className="font-semibold">{v}</dd></div>;

  return (
    <div className={audience === "customer" ? "container-x max-w-6xl py-8 sm:py-12" : ""}>
      <Link href={back} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-text-secondary hover:text-primary"><ArrowLeft className="h-4 w-4" />All orders</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl font-semibold sm:text-4xl">{order.orderNumber}</h1><p className="mt-1 text-sm text-text-secondary">Placed {formatDateTime(order.createdAt)}{vendorName && !seller ? ` · ${vendorName}` : ""}</p>
          <div className="mt-3 flex flex-wrap gap-2"><OrderStatusBadge status={order.orderStatus} /><StatusBadge status={order.paymentMode} /><StatusBadge status={order.paymentStatus} /></div></div>
        <div className="flex flex-wrap gap-2">
          {unpaid && <Button loading={busy} onClick={payNow}><CreditCard className="h-4 w-4" />Pay {formatINR(order.totalAmount)}</Button>}
          {canAdvance && <Button onClick={() => setModal("status")}>Update status</Button>}
          {canCancel && <Button variant="outline" onClick={() => setModal("cancel")}>Cancel{seller ? "" : " order"}</Button>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card><ProgressBar status={order.orderStatus} />
            {order.tracking?.trackingId && <p className="mt-5 rounded-xl bg-surface-2 px-4 py-3 text-sm"><b>{order.tracking.courierName ?? "Delivery"}</b> · {order.tracking.trackingId}{order.tracking.trackingUrl && <> · <a href={order.tracking.trackingUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary underline">Track</a></>}</p>}
            {order.cancelReason && order.orderStatus === "cancelled" && <p className="mt-5 rounded-xl bg-error-light px-4 py-3 text-sm text-error">Cancelled by {order.cancelledBy}: {order.cancelReason}</p>}</Card>

          <Card title={`Items (${order.items.length})`} pad={false}>
            <ul className="divide-y divide-border">{order.items.map((i) => (
              <li key={i._id} className="flex gap-4 p-5">
                <Link href={`/product/${i.product}`} className="h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-2"><SmartImage src={i.image} alt={i.name} className="h-full w-full object-cover" /></Link>
                <div className="min-w-0 flex-1"><p className={`font-bold ${i.status === "cancelled" ? "text-text-muted line-through" : ""}`}>{i.name}</p><p className="text-sm text-text-muted">{i.variantLabel} × {i.quantity} @ {formatINR(i.unitPrice)}</p>
                  {i.status === "cancelled" && <p className="mt-1 text-xs font-semibold text-error">Cancelled{i.refundAmount ? ` · ${formatINR(i.refundAmount)} refund` : ""}</p>}
                  {audience === "customer" && order.orderStatus === "delivered" && i.status === "active" && <Link href={`/product/${i.product}#reviews`} className="mt-1.5 inline-block text-xs font-bold text-primary hover:underline">Rate this dish</Link>}
                  {seller && i.status === "active" && <p className="mt-1 text-xs text-text-muted">Commission {i.commissionRate}% · {formatINR(i.commissionAmount)}</p>}</div>
                <b className="shrink-0">{formatINR(i.lineTotal)}</b>
              </li>))}</ul>
          </Card>
          <Card title="Activity"><Timeline items={order.timeline} /></Card>
        </div>

        <div className="space-y-6">
          <Card title="Payment summary"><dl className="space-y-2.5 text-sm">
            {row("Subtotal", formatINR(order.subtotal))}
            {order.discount > 0 && row(`Discount${order.couponCode ? ` (${order.couponCode})` : ""}`, `− ${formatINR(order.discount)}`, "text-success")}
            {row("Delivery", order.shippingFee ? formatINR(order.shippingFee) : "Free")}
            <div className="flex items-baseline justify-between border-t border-border pt-3"><dt className="font-bold">Total</dt><dd className="text-xl font-bold">{formatINR(order.totalAmount)}</dd></div>
            {order.refundedAmount > 0 && row("Refunded", formatINR(order.refundedAmount), "text-success")}
            {seller && <><div className="mt-2 border-t border-dashed border-border pt-3" />{row("Platform commission", formatINR(order.commissionTotal))}{row("Vendor earning", formatINR(order.vendorEarning), "text-primary")}</>}
          </dl></Card>

          <Card title="Delivery details"><div className="space-y-3.5 text-sm">
            <p className="flex gap-3"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span><b>{order.shippingAddress.name}</b><br />{order.shippingAddress.addressLine}{order.shippingAddress.landmark ? `, ${order.shippingAddress.landmark}` : ""}<br />{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}</span></p>
            <p className="flex gap-3"><Phone className="h-4 w-4 shrink-0 text-primary" />{order.shippingAddress.mobile}</p>
            {audience === "admin" && vendorName && <p className="flex gap-3"><Store className="h-4 w-4 shrink-0 text-primary" /><span>{vendorName}</span></p>}
            {seller && customer && <p className="text-text-muted">Customer: {customer.name} · {customer.email}</p>}
            {order.notes && <p className="rounded-xl bg-surface-2 p-3 text-text-secondary">“{order.notes}”</p>}
          </div></Card>

          {!!refunds.length && <Card title="Refunds"><ul className="space-y-3 text-sm">{refunds.map((r) => <li key={r._id} className="flex items-center justify-between gap-3"><span><b>{formatINR(r.amount)}</b><br /><span className="text-xs text-text-muted">{formatDateTime(r.createdAt)}</span></span><StatusBadge status={r.status} /></li>)}</ul></Card>}
        </div>
      </div>

      {modal === "cancel" && <CancelModal order={order as Order} open onClose={() => setModal(null)} busy={busy} reasonRequired={seller} onConfirm={cancel} />}
      {modal === "status" && <StatusModal order={order as Order} open onClose={() => setModal(null)} busy={busy} onConfirm={(b) => act(() => (api as typeof admin).updateOrderStatus(order._id, b), "Status updated")} />}
    </div>
  );
}
