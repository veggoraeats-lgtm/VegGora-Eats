"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes, ChefHat, CircleDollarSign, Percent, ShoppingBag, Undo2, Users } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { formatDate, formatDateTime, formatINR } from "@/src/lib/format";
import { admin } from "@/src/lib/services";
import type { Payout, Refund, Review, StockMovement, UserRow } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import Button from "@/src/components/ui/Button";
import { ErrorState, PageLoader, StatusBadge } from "@/src/components/ui/Feedback";
import { Field, Input, Select, Textarea } from "@/src/components/ui/Field";
import Modal from "@/src/components/ui/Modal";
import { Stars } from "@/src/components/ui/Visuals";
import { AreaChart, BarList, Card, DataTable, PageHeader, StatCard, Tabs } from "@/src/components/panel/PanelUI";
import { OrderPipeline, money } from "@/src/components/panel/DashboardParts";

export function AdminDashboard() {
  const { data, error, loading, refetch } = useQuery(() => admin.dashboard(), []);
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;
  const pending = (data.vendors.submitted ?? 0) + (data.vendors.under_review ?? 0) + (data.vendors.more_info ?? 0);
  return (
    <>
      <PageHeader title="Dashboard" text="Marketplace overview for the last 30 days." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<CircleDollarSign className="h-5 w-5" />} label="Sales (30 days)" value={money(data.revenue.grossSales)} sub={`${data.revenue.orders} delivered orders`} />
        <StatCard icon={<Percent className="h-5 w-5" />} label="Commission earned" value={money(data.revenue.commission)} sub={`Lifetime ${money(data.revenue.lifetime.commission)}`} tone="blue" />
        <StatCard icon={<ChefHat className="h-5 w-5" />} label="Kitchens" value={String(data.vendors.approved ?? 0)} sub={`${pending} awaiting review`} tone="amber" />
        <StatCard icon={<Users className="h-5 w-5" />} label="Customers" value={String(data.users.customer ?? 0)} sub={`${data.products.approved} live dishes`} tone="berry" />
      </div>
      {(pending > 0 || data.products.pending > 0 || data.refunds.needingAttention > 0) && (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {pending > 0 && <Link href="/admin/vendors" className="flex items-center gap-3 rounded-2xl bg-warning-light p-4 text-sm font-bold text-warning"><ChefHat className="h-5 w-5" />{pending} vendor application{pending > 1 ? "s" : ""} to review</Link>}
          {data.products.pending > 0 && <Link href="/admin/products" className="flex items-center gap-3 rounded-2xl bg-info-light p-4 text-sm font-bold text-info"><Boxes className="h-5 w-5" />{data.products.pending} dish{data.products.pending > 1 ? "es" : ""} awaiting approval</Link>}
          {data.refunds.needingAttention > 0 && <Link href="/admin/refunds" className="flex items-center gap-3 rounded-2xl bg-error-light p-4 text-sm font-bold text-error"><Undo2 className="h-5 w-5" />{data.refunds.needingAttention} refund{data.refunds.needingAttention > 1 ? "s" : ""} need attention</Link>}
        </div>
      )}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Commission"><AreaChart data={data.salesChart} valueKey="commission" /></Card>
        <Card title="Top kitchens"><BarList items={data.topVendors.map((v) => ({ label: v.storeName, value: v.earnings, sub: `${v.orders} orders` }))} /></Card>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2"><OrderPipeline counts={data.orders} basePath="/admin/orders" /><Card title="Top dishes"><BarList items={data.topProducts.map((p) => ({ label: p.name, value: p.sales, sub: `${p.quantity} sold` }))} /></Card></div>
      <p className="mt-6 flex items-center gap-2 text-sm text-text-muted"><ShoppingBag className="h-4 w-4" />Owed to vendors {money(data.payouts.owedToVendors)} · refunded {money(data.refunds.totalRefunded)}</p>
    </>
  );
}

export function RefundsView() {
  const { data, loading, refetch } = useQuery(() => admin.refunds({ limit: 50 }), []);
  return (
    <>
      <PageHeader title="Refunds" text="Cancelled and returned online orders. Failed refunds can be retried." />
      <DataTable<Refund> loading={loading} rows={data?.items} columns={[
        { key: "o", header: "Order", cell: (r) => (typeof r.order === "object" ? <Link href={`/admin/orders/${r.order._id}`} className="font-bold text-primary hover:underline">{r.order.orderNumber}</Link> : "") },
        { key: "c", header: "Customer", cell: (r) => r.customer?.name },
        { key: "a", header: "Amount", cell: (r) => <b>{formatINR(r.amount)}</b> },
        { key: "r", header: "Reason", cell: (r) => <span className="text-text-secondary">{r.failureReason || r.reason}</span> },
        { key: "d", header: "Date", cell: (r) => formatDate(r.createdAt) },
        { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        { key: "x", header: "", align: "right", cell: (r) => r.status === "failed" && <Button size="sm" variant="outline" onClick={() => admin.retryRefund(r._id).then(() => { toast.success("Retried"); refetch(); }).catch((e) => toast.error(errorMessage(e)))}>Retry</Button> },
      ]} />
    </>
  );
}

export function PayoutsView() {
  const { data, loading, refetch } = useQuery(() => admin.payouts({ limit: 50 }), []);
  const vendors = useQuery(() => admin.vendors({ status: "approved", limit: 100 }), []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ vendorId: "", amount: "", reference: "", note: "" });
  const [busy, setBusy] = useState(false);
  const chosen = vendors.data?.items.find((v) => v._id === f.vendorId);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await admin.createPayout({ vendorId: f.vendorId, amount: Number(f.amount), reference: f.reference || undefined, note: f.note || undefined }); toast.success("Payout recorded"); setOpen(false); setF({ vendorId: "", amount: "", reference: "", note: "" }); refetch(); vendors.refetch(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Vendor payouts" text="Record money you have transferred to kitchens. The amount cannot exceed their balance." actions={<Button size="sm" onClick={() => setOpen(true)}>Record payout</Button>} />
      <DataTable<Payout> loading={loading} rows={data?.items} columns={[
        { key: "v", header: "Kitchen", cell: (p) => <b>{typeof p.vendor === "object" ? p.vendor?.storeName : ""}</b> },
        { key: "a", header: "Amount", cell: (p) => formatINR(p.amount) }, { key: "r", header: "Reference", cell: (p) => p.reference || "-" },
        { key: "d", header: "Paid on", cell: (p) => formatDateTime(p.paidAt) }, { key: "b", header: "By", cell: (p) => p.paidBy?.name },
      ]} />
      <Modal open={open} onClose={() => setOpen(false)} title="Record a payout" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" form="po" loading={busy} disabled={!f.vendorId || !f.amount}>Save</Button></>}>
        <form id="po" onSubmit={submit} className="space-y-4">
          <Field label="Kitchen" hint={chosen?.stats ? `Balance to pay: ${formatINR(chosen.stats.balance)}` : undefined}><Select value={f.vendorId} onChange={(e) => setF({ ...f, vendorId: e.target.value })}><option value="">Select</option>{vendors.data?.items.map((v) => <option key={v._id} value={v._id}>{v.storeName}</option>)}</Select></Field>
          <Field label="Amount (₹)"><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} /></Field>
          <Field label="UTR / reference"><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
          <Field label="Note"><Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </form>
      </Modal>
    </>
  );
}

export function ReviewsView({ audience }: { audience: "admin" | "vendor" }) {
  const router = useRouter();
  const { data, loading, refetch } = useQuery(() => (audience === "admin" ? admin.reviews({ limit: 30 }) : import("@/src/lib/services").then((m) => m.vendor.reviews({ limit: 30 }))), [audience]);
  const [reply, setReply] = useState<Review | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!reply || !text.trim()) return; setBusy(true);
    try { const m = await import("@/src/lib/services"); await m.vendor.replyReview(reply._id, text.trim()); toast.success("Reply posted"); setReply(null); setText(""); refetch(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  void router;
  return (
    <>
      <PageHeader title="Reviews" text={audience === "admin" ? "Hide or remove reviews that break the rules." : "Thank customers or respond to feedback."} />
      <DataTable<Review> loading={loading} rows={data?.items} empty={<p className="py-12 text-center text-sm text-text-muted">No reviews yet.</p>} columns={[
        { key: "p", header: "Dish", cell: (r) => <b>{r.product?.name}</b> },
        { key: "r", header: "Rating", cell: (r) => <Stars value={r.rating} /> },
        { key: "c", header: "Review", cell: (r) => <div className="max-w-md"><p className="font-semibold">{r.title}</p><p className="line-clamp-2 text-text-secondary">{r.comment}</p><p className="text-xs text-text-muted">{r.user?.name} · {formatDate(r.createdAt)}</p>{r.vendorReply && <p className="mt-1 text-xs text-primary">Replied: {r.vendorReply.text}</p>}</div> },
        { key: "s", header: "", cell: (r) => audience === "admin" && <StatusBadge status={r.status ?? "published"} /> },
        { key: "x", header: "", align: "right", cell: (r) => audience === "vendor" ? <Button size="sm" variant="outline" onClick={() => { setReply(r); setText(r.vendorReply?.text ?? ""); }}>{r.vendorReply ? "Edit reply" : "Reply"}</Button> : (
          <div className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={() => admin.moderateReview(r._id, r.status === "hidden" ? "published" : "hidden").then(refetch)}>{r.status === "hidden" ? "Show" : "Hide"}</Button><Button size="sm" variant="ghost" onClick={() => admin.deleteReview(r._id).then(refetch)}>Delete</Button></div>) },
      ]} />
      <Modal open={!!reply} onClose={() => setReply(null)} title="Reply to review" footer={<><Button variant="ghost" onClick={() => setReply(null)}>Cancel</Button><Button loading={busy} onClick={send}>Post reply</Button></>}><Textarea rows={4} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} /></Modal>
    </>
  );
}

export function UsersView() {
  const [tab, setTab] = useState<"customer" | "vendor">("customer");
  const [page, setPage] = useState(1);
  const { data, loading, refetch } = useQuery(() => admin.users({ role: tab, page, limit: 20 }), [tab, page]);
  return (
    <>
      <PageHeader title="People" text="Customers and vendor accounts." />
      <div className="mb-5"><Tabs value={tab} onChange={(t) => { setTab(t); setPage(1); }} tabs={[{ value: "customer", label: "Customers" }, { value: "vendor", label: "Vendor accounts" }]} /></div>
      <DataTable<UserRow> loading={loading} rows={data?.items} pagination={data?.pagination} onPage={setPage} columns={[
        { key: "n", header: "Name", cell: (u) => <div><p className="font-bold">{u.name}</p><p className="text-xs text-text-muted">{u.email}</p></div> },
        { key: "m", header: "Mobile", cell: (u) => u.mobile || "-" }, { key: "j", header: "Joined", cell: (u) => formatDate(u.createdAt) },
        { key: "s", header: "Status", cell: (u) => <StatusBadge status={u.status} /> },
        { key: "x", header: "", align: "right", cell: (u) => <Button size="sm" variant="ghost" onClick={() => admin.setUserStatus(u._id, u.status === "active" ? "blocked" : "active").then(() => { toast.success("Updated"); refetch(); }).catch((e) => toast.error(errorMessage(e)))}>{u.status === "active" ? "Block" : "Unblock"}</Button> },
      ]} />
    </>
  );
}

export function MessagesView() {
  const [tab, setTab] = useState<"m" | "s">("m");
  const msgs = useQuery(() => admin.contacts({ limit: 50 }), [], { enabled: tab === "m" });
  const subs = useQuery(() => admin.subscribers({ limit: 100 }), [], { enabled: tab === "s" });
  return (
    <>
      <PageHeader title="Messages" text="Contact form messages and newsletter sign-ups." />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: "m", label: "Contact messages" }, { value: "s", label: "Subscribers" }]} /></div>
      {tab === "m" ? (
        <DataTable loading={msgs.loading} rows={msgs.data?.items} columns={[
          { key: "n", header: "From", cell: (m) => <div><p className="font-bold">{m.name}</p><p className="text-xs text-text-muted">{m.email}</p></div> },
          { key: "s", header: "Message", cell: (m) => <div className="max-w-lg"><p className="font-semibold">{m.subject}</p><p className="text-text-secondary">{m.message}</p></div> },
          { key: "d", header: "Date", cell: (m) => formatDate(m.createdAt) },
          { key: "x", header: "", align: "right", cell: (m) => (m.isResolved ? <StatusBadge status="approved" /> : <Button size="sm" variant="outline" onClick={() => admin.resolveContact(m._id).then(msgs.refetch)}>Mark resolved</Button>) },
        ]} />
      ) : <DataTable loading={subs.loading} rows={subs.data?.items} columns={[{ key: "e", header: "Email", cell: (s) => s.email }, { key: "d", header: "Joined", cell: (s) => formatDate(s.createdAt) }]} />}
    </>
  );
}

export function LedgerView() {
  const [page, setPage] = useState(1);
  const { data, loading } = useQuery(() => admin.stockMovements({ page, limit: 25 }), [page]);
  return (
    <>
      <PageHeader title="Stock ledger" text="Every stock change: sales, cancellations, returns and manual edits." />
      <DataTable<StockMovement> loading={loading} rows={data?.items} pagination={data?.pagination} onPage={setPage} columns={[
        { key: "p", header: "Dish", cell: (m) => <b>{m.product?.name}</b> }, { key: "v", header: "Kitchen", cell: (m) => m.vendor?.storeName },
        { key: "c", header: "Change", cell: (m) => <b className={m.change < 0 ? "text-error" : "text-success"}>{m.change > 0 ? `+${m.change}` : m.change}</b> },
        { key: "b", header: "Stock", cell: (m) => `${m.before} → ${m.after}` }, { key: "r", header: "Reason", cell: (m) => m.reason.replace(/_/g, " ") }, { key: "d", header: "When", cell: (m) => formatDateTime(m.createdAt) },
      ]} />
    </>
  );
}
