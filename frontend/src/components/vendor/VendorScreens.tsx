"use client";

import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { formatDate, formatINR } from "@/src/lib/format";
import { vendor as vendorApi } from "@/src/lib/services";
import type { InventoryRow, Payout } from "@/src/lib/types";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useQuery } from "@/src/hooks/useQuery";
import Button from "@/src/components/ui/Button";
import { Badge } from "@/src/components/ui/Feedback";
import { Field, Input } from "@/src/components/ui/Field";
import Modal from "@/src/components/ui/Modal";
import { SmartImage } from "@/src/components/ui/Visuals";
import { Card, DataTable, PageHeader, StatCard, Tabs } from "@/src/components/panel/PanelUI";
import { Banknote, CircleDollarSign, Wallet } from "lucide-react";

export function InventoryView() {
  const [stock, setStock] = useState<"" | "low" | "out" | "in">("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounce(q.trim(), 300);
  const { data, loading, refetch } = useQuery(() => vendorApi.inventory({ stock: stock || undefined, q: dq || undefined, page, limit: 20 }), [stock, dq, page]);
  const [row, setRow] = useState<InventoryRow | null>(null);
  const [mode, setMode] = useState<"set" | "add">("add");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!row) return; const n = Number(qty);
    if (!Number.isFinite(n) || qty === "") return toast.error("Enter a quantity.");
    setBusy(true);
    try { await vendorApi.adjustStock(row.productId, row.variantId, { mode, quantity: n, note: note.trim() || undefined }); toast.success("Stock updated"); setRow(null); setQty(""); setNote(""); refetch(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Inventory" text="Keep quantities accurate. Every change is recorded. Made-to-order dishes are not tracked here." />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={stock} onChange={(s) => { setStock(s); setPage(1); }} tabs={[{ value: "", label: "All" }, { value: "low", label: "Low stock" }, { value: "out", label: "Sold out" }, { value: "in", label: "In stock" }]} />
        <div className="w-full sm:w-64"><Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search dishes" aria-label="Search inventory" /></div>
      </div>
      <DataTable<InventoryRow & { _id?: string }> rowKey={(r) => r.variantId} loading={loading} rows={data?.items} pagination={data?.pagination} onPage={setPage} empty={<p className="py-12 text-center text-sm text-text-muted">Nothing matches.</p>}
        columns={[
          { key: "p", header: "Dish", cell: (r) => <div className="flex items-center gap-3"><span className="h-11 w-11 overflow-hidden rounded-lg bg-surface-2"><SmartImage src={r.image} alt="" className="h-full w-full object-cover" /></span><div><p className="font-bold">{r.name}</p><p className="text-xs text-text-muted">{r.variantLabel}</p></div></div> },
          { key: "pr", header: "Price", cell: (r) => formatINR(r.discountedPrice || r.price) },
          { key: "s", header: "In stock", cell: (r) => <b className={r.stock === 0 ? "text-error" : r.isLow ? "text-warning" : ""}>{r.stock}</b> },
          { key: "t", header: "", cell: (r) => (r.stock === 0 ? <Badge tone="red">Sold out</Badge> : r.isLow ? <Badge tone="amber">Low</Badge> : null) },
          { key: "x", header: "", align: "right", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setRow(r); setMode("add"); }}>Update</Button> },
        ]} />
      <Modal open={!!row} onClose={() => setRow(null)} title="Update stock" description={row ? `${row.name} · ${row.variantLabel} (now ${row.stock})` : ""} size="sm" footer={<><Button variant="ghost" onClick={() => setRow(null)}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></>}>
        <div className="space-y-4">
          <div className="flex gap-2">{(["add", "set"] as const).map((m) => <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={`flex-1 rounded-full border px-4 py-2 text-sm font-semibold ${mode === m ? "border-primary bg-primary text-white" : "border-border-strong"}`}>{m === "add" ? "Add / remove" : "Set exact count"}</button>)}</div>
          <Field label={mode === "add" ? "Quantity to add (use a minus to remove)" : "New stock count"}><Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d-]/g, ""))} autoFocus /></Field>
          <Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Fresh batch" /></Field>
        </div>
      </Modal>
    </>
  );
}

export function PayoutsView() {
  const { data, loading } = useQuery(() => vendorApi.payouts({ limit: 50 }), []);
  return (
    <>
      <PageHeader title="Payouts" text="Money Veggora has transferred to you." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard icon={<CircleDollarSign className="h-5 w-5" />} label="Lifetime earnings" value={formatINR(data?.balance.lifetimeEarnings ?? 0, true)} />
        <StatCard icon={<Banknote className="h-5 w-5" />} label="Paid out" value={formatINR(data?.balance.paidOut ?? 0, true)} tone="blue" />
        <StatCard icon={<Wallet className="h-5 w-5" />} label="Balance to be paid" value={formatINR(data?.balance.availableBalance ?? 0, true)} sub="Earnings from delivered orders" tone="amber" />
      </div>
      <Card title="Payout history" pad={false}><DataTable<Payout> loading={loading} rows={data?.data} empty={<p className="py-12 text-center text-sm text-text-muted">No payouts yet.</p>} columns={[
        { key: "d", header: "Date", cell: (p) => formatDate(p.paidAt) }, { key: "a", header: "Amount", cell: (p) => <b>{formatINR(p.amount)}</b> }, { key: "r", header: "Reference", cell: (p) => p.reference || "-" }, { key: "n", header: "Note", cell: (p) => p.note || "-" },
      ]} /></Card>
    </>
  );
}
