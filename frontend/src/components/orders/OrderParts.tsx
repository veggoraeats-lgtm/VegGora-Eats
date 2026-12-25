"use client";

import { useState } from "react";
import { Check, Circle } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { formatDateTime, formatINR } from "@/src/lib/format";
import type { Order, OrderStatus } from "@/src/lib/types";
import Button from "@/src/components/ui/Button";
import { Badge } from "@/src/components/ui/Feedback";
import { Field, Input, Textarea } from "@/src/components/ui/Field";
import Modal from "@/src/components/ui/Modal";
import { SmartImage } from "@/src/components/ui/Visuals";

/** Kitchen-friendly names for the order lifecycle. */
export const ORDER_LABELS: Record<OrderStatus, string> = {
  pending: "Order received", processing: "Preparing", packed: "Ready", shipped: "On the way", out_for_delivery: "Out for delivery",
  delivered: "Delivered", cancelled: "Cancelled", rto_initiated: "Delivery failed", rto_in_transit: "Returning", rto_delivered: "Returned",
};
const TONE: Record<OrderStatus, "amber" | "blue" | "green" | "red" | "gray"> = {
  pending: "amber", processing: "blue", packed: "blue", shipped: "blue", out_for_delivery: "blue", delivered: "green", cancelled: "red", rto_initiated: "amber", rto_in_transit: "amber", rto_delivered: "gray",
};
export const OrderStatusBadge = ({ status }: { status: OrderStatus }) => <Badge tone={TONE[status]}>{ORDER_LABELS[status]}</Badge>;

/** Same allowed steps as the server. */
export const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  pending: ["processing"], processing: ["packed"], packed: ["shipped"], shipped: ["out_for_delivery", "delivered", "rto_initiated"],
  out_for_delivery: ["delivered", "rto_initiated"], rto_initiated: ["rto_in_transit", "rto_delivered"], rto_in_transit: ["rto_delivered"],
  delivered: [], cancelled: [], rto_delivered: [],
};
export const SELLER_CANCELLABLE: OrderStatus[] = ["pending", "processing", "packed"];
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ["pending", "processing"];

const STEPS: OrderStatus[] = ["pending", "processing", "packed", "shipped", "out_for_delivery", "delivered"];

/** Horizontal progress for the happy path; the timeline below has the full history. */
export function ProgressBar({ status }: { status: OrderStatus }) {
  if (["cancelled", "rto_initiated", "rto_in_transit", "rto_delivered"].includes(status)) {
    return <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm font-semibold">{ORDER_LABELS[status]}</p>;
  }
  const at = STEPS.indexOf(status);
  return (
    <ol className="flex items-start" aria-label="Order progress">
      {STEPS.map((s, i) => (
        <li key={s} className="relative flex flex-1 flex-col items-center text-center">
          {i > 0 && <span className={cn("absolute right-1/2 top-3.5 h-0.5 w-full", i <= at ? "bg-primary" : "bg-border")} />}
          <span className={cn("relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 bg-surface", i <= at ? "border-primary bg-primary text-white" : "border-border-strong text-text-muted")}>{i <= at ? <Check className="h-4 w-4" /> : <Circle className="h-2 w-2" />}</span>
          <span className={cn("mt-2 hidden text-[11px] font-semibold sm:block", i <= at ? "text-foreground" : "text-text-muted")}>{ORDER_LABELS[s]}</span>
        </li>
      ))}
    </ol>
  );
}

export function Timeline({ items }: { items: Order["timeline"] }) {
  return (
    <ol className="space-y-5">
      {[...items].reverse().map((t, i) => (
        <li key={`${t.date}-${i}`} className="relative flex gap-4 pl-1">
          <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", i === 0 ? "bg-primary ring-4 ring-primary/15" : "bg-border-strong")} />
          <div><p className="text-sm font-bold">{ORDER_LABELS[t.status as OrderStatus] ?? t.status}</p>{t.message && <p className="text-sm text-text-secondary">{t.message}</p>}<p className="text-xs text-text-muted">{formatDateTime(t.date)} · {t.by}</p></div>
        </li>
      ))}
    </ol>
  );
}

/** Cancel the whole order or only some items. */
export function CancelModal({ order, open, onClose, onConfirm, reasonRequired, busy }: {
  order: Order; open: boolean; onClose: () => void; reasonRequired?: boolean; busy?: boolean; onConfirm: (b: { itemIds?: string[]; reason: string }) => void;
}) {
  const active = order.items.filter((i) => i.status === "active");
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const all = !picked.length || picked.length === active.length;
  const refund = order.paymentMode === "ONLINE" && ["paid", "partially_refunded"].includes(order.paymentStatus);
  const amount = (all ? active : active.filter((i) => picked.includes(i._id))).reduce((s, i) => s + i.lineTotal - i.discountShare, 0) + (all ? order.shippingFee : 0);
  return (
    <Modal open={open} onClose={onClose} title="Cancel order" description={order.orderNumber} size="md"
      footer={<><Button variant="ghost" onClick={onClose}>Keep order</Button><Button variant="danger" loading={busy} onClick={() => { if (reasonRequired && reason.trim().length < 3) return; onConfirm({ itemIds: all ? undefined : picked, reason: reason.trim() }); }} disabled={reasonRequired && reason.trim().length < 3}>{all ? "Cancel whole order" : `Cancel ${picked.length} item${picked.length > 1 ? "s" : ""}`}</Button></>}>
      {active.length > 1 && (
        <div className="mb-5"><p className="mb-2 text-sm font-bold">Which items? <span className="font-normal text-text-muted">(leave empty to cancel everything)</span></p>
          <ul className="space-y-2">{active.map((i) => (
            <li key={i._id}><label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3 hover:border-primary/50"><input type="checkbox" checked={picked.includes(i._id)} onChange={() => toggle(i._id)} className="h-4 w-4 accent-[var(--primary)]" />
              <span className="h-10 w-9 shrink-0 overflow-hidden rounded bg-surface-2"><SmartImage src={i.image} alt="" className="h-full w-full object-cover" /></span><span className="min-w-0 flex-1 text-sm"><b className="line-clamp-1">{i.name}</b><span className="text-text-muted">{i.variantLabel} × {i.quantity}</span></span><b className="text-sm">{formatINR(i.lineTotal)}</b></label></li>))}</ul></div>
      )}
      <Field label={reasonRequired ? "Reason (the customer will see this)" : "Reason (optional)"}><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell us why" /></Field>
      {refund && <p className="mt-4 rounded-xl bg-success-light px-4 py-3 text-sm text-success">{formatINR(amount)} will be refunded to the original payment method.</p>}
    </Modal>
  );
}

/** Move an order to its next stage (vendor / admin). */
export function StatusModal({ order, open, onClose, onConfirm, busy }: { order: Order; open: boolean; onClose: () => void; busy?: boolean; onConfirm: (b: Record<string, unknown>) => void }) {
  const options = NEXT_STATUSES[order.orderStatus];
  const [status, setStatus] = useState<OrderStatus>(options[0]);
  const [note, setNote] = useState("");
  const [courier, setCourier] = useState(order.tracking?.courierName ?? "");
  const [trackingId, setTrackingId] = useState(order.tracking?.trackingId ?? "");
  const [trackingUrl, setTrackingUrl] = useState(order.tracking?.trackingUrl ?? "");
  return (
    <Modal open={open} onClose={onClose} title="Update order status" description={`${order.orderNumber} is currently “${ORDER_LABELS[order.orderStatus]}”`} size="md"
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={busy} onClick={() => onConfirm({ status, note: note.trim() || undefined, ...(status === "shipped" ? { courierName: courier || undefined, trackingId: trackingId || undefined, trackingUrl: trackingUrl || undefined } : {}) })}>Update</Button></>}>
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="New status">{options.map((o) => <button key={o} type="button" role="radio" aria-checked={status === o} onClick={() => setStatus(o)} className={cn("rounded-full border px-4 py-2 text-sm font-semibold", status === o ? "border-primary bg-primary text-white" : "border-border-strong hover:border-primary")}>{ORDER_LABELS[o]}</button>)}</div>
        {status === "shipped" && <div className="grid gap-4 sm:grid-cols-2"><Field label="Delivery partner / rider"><Input value={courier} onChange={(e) => setCourier(e.target.value)} /></Field><Field label="Tracking ID / rider phone"><Input value={trackingId} onChange={(e) => setTrackingId(e.target.value)} /></Field><Field label="Tracking link (optional)" className="sm:col-span-2"><Input value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} placeholder="https://" /></Field></div>}
        <Field label="Note for the customer (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
      </div>
    </Modal>
  );
}
