"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { formatINR } from "@/src/lib/format";
import { admin, vendor as vendorApi } from "@/src/lib/services";
import type { Product } from "@/src/lib/types";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useQuery } from "@/src/hooks/useQuery";
import Button from "@/src/components/ui/Button";
import { ConfirmDialog, StatusBadge } from "@/src/components/ui/Feedback";
import { Input, Textarea } from "@/src/components/ui/Field";
import Modal from "@/src/components/ui/Modal";
import { SmartImage } from "@/src/components/ui/Visuals";
import { DataTable, PageHeader, Tabs } from "@/src/components/panel/PanelUI";

type Tab = "" | "pending" | "approved" | "rejected";

export default function ProductsManager({ audience }: { audience: "vendor" | "admin" }) {
  const base = audience === "admin" ? "/admin/products" : "/vendor/products";
  const [tab, setTab] = useState<Tab>(audience === "admin" ? "pending" : "");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounce(q.trim(), 300);
  const { data, loading, refetch } = useQuery(() => (audience === "admin" ? admin.products : vendorApi.products)({ status: tab || undefined, q: dq || undefined, page, limit: 15 }), [tab, dq, page]);
  const [del, setDel] = useState<Product | null>(null);
  const [reject, setReject] = useState<Product | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); await refetch(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); setDel(null); setReject(null); setReason(""); }
  };

  return (
    <>
      <PageHeader title={audience === "admin" ? "All products" : "Menu & products"} text={audience === "admin" ? "Review new dishes, or manage any vendor's menu." : "Dishes and products you sell."}
        actions={<Button href={audience === "admin" ? "/admin/products/new" : `${base}/new`} size="sm"><Plus className="h-4 w-4" />{audience === "admin" ? "Add a dish for a vendor" : "Add a dish"}</Button>} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs<Tab> value={tab} onChange={(t) => { setTab(t); setPage(1); }} tabs={[{ value: "", label: "All" }, { value: "pending", label: "Awaiting review" }, { value: "approved", label: "Live" }, { value: "rejected", label: "Rejected" }]} />
        <div className="flex h-10 w-full items-center gap-2 rounded-full border border-border-strong bg-surface px-3.5 sm:w-64"><Search className="h-4 w-4 text-text-muted" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by name" aria-label="Search products" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></div>
      </div>

      <DataTable<Product> loading={loading} rows={data?.items} pagination={data?.pagination} onPage={setPage}
        empty={<div className="py-14 text-center text-sm text-text-muted">No products here yet.</div>}
        columns={[
          { key: "p", header: "Dish", cell: (p) => (
            <div className="flex items-center gap-3"><span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-2"><SmartImage src={p.images[0]?.url} alt="" className="h-full w-full object-cover" /></span>
              <div className="min-w-0"><Link href={`${base}/${p._id}`} className="line-clamp-1 font-bold hover:text-primary">{p.name}</Link><p className="text-xs text-text-muted">{p.category?.name}{audience === "admin" && p.vendor ? ` · ${p.vendor.storeName}` : ""}</p>
                {p.status === "rejected" && p.rejectionReason && <p className="text-xs text-error">{p.rejectionReason}</p>}</div></div>) },
          { key: "price", header: "Price", cell: (p) => <span className="font-semibold">{p.minSellingPrice === p.maxSellingPrice ? formatINR(p.minSellingPrice) : `${formatINR(p.minSellingPrice)} – ${formatINR(p.maxSellingPrice)}`}</span> },
          { key: "stock", header: "Stock", cell: (p) => (p.trackStock === false ? <span className="text-text-muted">Made to order</span> : <span className={p.totalStock === 0 ? "font-bold text-error" : ""}>{p.totalStock ?? 0}</span>) },
          { key: "st", header: "Status", cell: (p) => <div className="flex flex-col items-start gap-1"><StatusBadge status={p.status ?? "pending"} />{p.isActive === false && <span className="text-xs text-text-muted">Hidden</span>}</div> },
          { key: "a", header: "", align: "right", cell: (p) => (
            <div className="flex justify-end gap-1">
              {audience === "admin" && p.status !== "approved" && <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => admin.moderateProduct(p._id, { status: "approved" }), "Approved")}>Approve</Button>}
              {audience === "admin" && p.status !== "rejected" && <Button size="sm" variant="ghost" onClick={() => setReject(p)}>Reject</Button>}
              {audience === "vendor" && <button aria-label={p.isActive === false ? "Show on menu" : "Hide from menu"} title={p.isActive === false ? "Show on menu" : "Hide from menu"} onClick={() => run(() => vendorApi.toggleProduct(p._id, p.isActive === false), p.isActive === false ? "Now visible" : "Hidden")} className="rounded-full p-2 hover:bg-surface-2">{p.isActive === false ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>}
              <Link href={`${base}/${p._id}`} aria-label="Edit" className="rounded-full p-2 hover:bg-surface-2"><Pencil className="h-4 w-4" /></Link>
              <button aria-label="Delete" onClick={() => setDel(p)} className="rounded-full p-2 text-error hover:bg-error-light"><Trash2 className="h-4 w-4" /></button>
            </div>) },
        ]} />

      <ConfirmDialog open={!!del} danger loading={busy} title="Delete this dish?" message={`“${del?.name}” will be removed. Dishes that already have orders cannot be deleted. Hide them instead.`} confirmLabel="Delete"
        onClose={() => setDel(null)} onConfirm={() => del && run(() => (audience === "admin" ? admin.deleteProduct(del._id) : vendorApi.deleteProduct(del._id)), "Deleted")} />
      <Modal open={!!reject} onClose={() => setReject(null)} title="Reject this dish" size="sm" footer={<><Button variant="ghost" onClick={() => setReject(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={() => reject && run(() => admin.moderateProduct(reject._id, { status: "rejected", reason: reason.trim() || undefined }), "Rejected")}>Reject</Button></>}>
        <p className="mb-3 text-sm text-text-secondary">The vendor will see this reason.</p><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Please add clear ingredient information" /><Input className="hidden" readOnly />
      </Modal>
    </>
  );
}
