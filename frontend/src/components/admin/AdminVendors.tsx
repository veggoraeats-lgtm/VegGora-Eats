"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, ExternalLink, FileText, Leaf, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { formatDate, formatDateTime, formatINR, humanize } from "@/src/lib/format";
import { admin } from "@/src/lib/services";
import type { VendorProfile } from "@/src/lib/types";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useQuery } from "@/src/hooks/useQuery";
import Button from "@/src/components/ui/Button";
import { ErrorState, PageLoader, StatusBadge } from "@/src/components/ui/Feedback";
import { Field, Input, Textarea } from "@/src/components/ui/Field";
import Modal from "@/src/components/ui/Modal";
import { Card, DataTable, PageHeader, Tabs } from "@/src/components/panel/PanelUI";
import { TagInput } from "@/src/components/vendor/formKit";
import { Select } from "@/src/components/ui/Field";

type Tab = "review" | "draft" | "live" | "other";
const GROUPS: Record<Tab, string> = { review: "submitted,under_review,more_info", draft: "draft", live: "approved", other: "rejected,on_hold,suspended,compliance_expired" };

export function VendorsList() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("review");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounce(q.trim(), 300);
  const { data, loading } = useQuery(() => admin.vendors({ status: GROUPS[tab], q: dq || undefined, page, limit: 15 }), [tab, dq, page]);
  const counts = useQuery(() => Promise.all((Object.keys(GROUPS) as Tab[]).map((t) => admin.vendors({ status: GROUPS[t], limit: 1 }).then((r) => [t, r.pagination.total] as const))), []);
  const count = (t: Tab) => counts.data?.find(([k]) => k === t)?.[1];
  return (
    <>
      <PageHeader title="Vendors" text="Review applications and manage kitchens." actions={<Button size="sm" variant="outline" href="/admin/vendors/new"><Plus className="h-4 w-4" />Add vendor</Button>} />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs<Tab> value={tab} onChange={(t) => { setTab(t); setPage(1); }} tabs={[{ value: "review", label: "Needs review", count: count("review") }, { value: "live", label: "Approved", count: count("live") }, { value: "draft", label: "Drafts", count: count("draft") }, { value: "other", label: "On hold / rejected", count: count("other") }]} />
        <div className="w-full lg:w-64"><Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by name or email" aria-label="Search vendors" /></div>
      </div>
      <DataTable<VendorProfile> loading={loading} rows={data?.items} pagination={data?.pagination} onPage={setPage} onRowClick={(v) => router.push(`/admin/vendors/${v._id}`)}
        empty={<p className="py-14 text-center text-sm text-text-muted">No vendors in this list.</p>}
        columns={[
          { key: "n", header: "Kitchen", cell: (v) => <div><p className="font-bold">{v.storeName}</p><p className="text-xs text-text-muted">{typeof v.user === "object" ? v.user.email : ""}</p></div> },
          { key: "a", header: "Type", cell: (v) => <span className="text-text-secondary">{(v.activities ?? []).map(humanize).join(", ") || "-"}</span> },
          { key: "c", header: "City", cell: (v) => v.address?.city ?? "-" },
          { key: "f", header: "FSSAI", cell: (v) => (v.requiresFssai ? <StatusBadge status={v.fssai?.status ?? "not_provided"} /> : <span className="text-text-muted">n/a</span>) },
          { key: "s", header: "Status", cell: (v) => <StatusBadge status={v.status} /> },
          { key: "p", header: "Dishes", align: "right", cell: (v) => v.stats?.products ?? 0 },
          { key: "r", header: "Revenue", align: "right", cell: (v) => <b>{formatINR(v.stats?.revenue ?? 0, true)}</b> },
        ]} />
    </>
  );
}

type Action = "start_review" | "approve" | "reject" | "hold" | "request_info" | "suspend" | "reactivate";
const ACTION_LABEL: Record<Action, string> = { start_review: "Start review", approve: "Approve", reject: "Reject", hold: "Put on hold", request_info: "Request more information", suspend: "Suspend", reactivate: "Reactivate" };
const NEEDS_NOTE: Action[] = ["reject", "hold", "request_info", "suspend"];
const ACTIONS_FOR: Record<string, Action[]> = {
  draft: ["approve"], submitted: ["start_review", "approve", "request_info", "hold", "reject"], under_review: ["approve", "request_info", "hold", "reject"], more_info: ["approve", "hold", "reject"],
  approved: ["suspend"], rejected: ["reactivate"], on_hold: ["approve", "reject", "reactivate"], suspended: ["reactivate"], compliance_expired: ["reactivate", "suspend"],
};

/** For kitchens you onboard yourself: enter the FSSAI number and delivery area collected by phone. */
function OfflineDetails({ v, onSaved }: { v: VendorProfile; onSaved: () => void }) {
  const [number, setNumber] = useState(v.fssai?.number ?? "");
  const [type, setType] = useState(v.fssai?.type ?? "");
  const [validTill, setValidTill] = useState(v.fssai?.validTill?.slice(0, 10) ?? "");
  const [pins, setPins] = useState<string[]>(v.serviceablePincodes ?? []);
  const [radius, setRadius] = useState(String(v.deliveryRadiusKm ?? ""));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await admin.saveVendorApplication(v._id, {
        ...(v.requiresFssai && number ? { fssai: { number, ...(type ? { type } : {}), ...(validTill ? { validTill } : {}) } } : {}),
        serviceablePincodes: pins, deliveryRadiusKm: Number(radius) || 0,
      });
      toast.success("Saved"); onSaved();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Card title="Delivery area & FSSAI (edit for the vendor)">
      <div className="space-y-4">
        <Field label="Pincodes they deliver to" hint="Customers in these pincodes see this kitchen."><TagInput value={pins} onChange={setPins} validate={(p) => /^[1-9][0-9]{5}$/.test(p)} placeholder="Type a pincode, press Enter" /></Field>
        <Field label="Delivery radius (km)"><Input inputMode="decimal" value={radius} onChange={(e) => setRadius(e.target.value.replace(/[^\d.]/g, ""))} /></Field>
        {v.requiresFssai && (<>
          <Field label="FSSAI number"><Input inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 14))} /></Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Type"><Select value={type} onChange={(e) => setType(e.target.value)}><option value="">Select</option><option value="registration">Registration</option><option value="state_licence">State licence</option><option value="central_licence">Central licence</option></Select></Field>
            <Field label="Valid till"><Input type="date" value={validTill} onChange={(e) => setValidTill(e.target.value)} /></Field></div>
        </>)}
        <Button size="sm" loading={busy} onClick={save}>Save details</Button>
      </div>
    </Card>
  );
}

const Row = ({ l, v }: { l: string; v?: React.ReactNode }) => <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-secondary">{l}</dt><dd className="text-right font-semibold">{v || <span className="text-text-muted">-</span>}</dd></div>;
const Doc = ({ l, d }: { l: string; d?: { url: string; name?: string } }) => d?.url ? <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"><FileText className="h-4 w-4" />{l}</a> : null;

export function VendorReview() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, refetch } = useQuery(() => admin.vendor(id), [id]);
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [fields, setFields] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminNote, setAdminNote] = useState("");
  const [commission, setCommission] = useState<string | null>(null);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error ?? "Vendor not found"} onRetry={refetch} />;
  const v = data.vendor;
  const wrap = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast.success(ok); await refetch(); return true; } catch (e) { toast.error(errorMessage(e)); return false; } finally { setBusy(false); } };

  const run = async () => {
    if (!action) return;
    if (NEEDS_NOTE.includes(action) && !note.trim()) return toast.error("Add a note. The vendor will see it.");
    if (await wrap(() => admin.reviewVendor(v._id, { action, note: note.trim() || undefined, fields: fields.split(",").map((f) => f.trim()).filter(Boolean) }), "Done")) { setAction(null); setNote(""); setFields(""); }
  };
  const fs = v.fssai; const addr = v.address;

  return (
    <>
      <Link href="/admin/vendors" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-text-secondary hover:text-primary"><ArrowLeft className="h-4 w-4" />All vendors</Link>
      <PageHeader title={v.storeName} text={`${typeof v.user === "object" ? v.user.email : ""} · applied ${formatDate(v.submittedAt ?? v.createdAt)}`}
        actions={<><StatusBadge status={v.status} />{(ACTIONS_FOR[v.status] ?? []).map((a) => <Button key={a} size="sm" variant={a === "approve" || a === "reactivate" ? "primary" : a === "reject" || a === "suspend" ? "danger" : "outline"} onClick={() => setAction(a)}>{ACTION_LABEL[a]}</Button>)}<Button size="sm" variant="secondary" href="/admin/products/new">Add dish</Button></>} />
      {v.statusReason && !["approved", "draft"].includes(v.status) && <p className="mb-6 rounded-2xl bg-surface-2 px-5 py-3 text-sm"><b>Last note:</b> {v.statusReason}</p>}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card title="Business"><dl className="divide-y divide-border">
            <Row l="Owner" v={v.ownerName} /><Row l="Activities" v={(v.activities ?? []).map(humanize).join(", ")} /><Row l="Constitution" v={humanize(v.constitution ?? "")} /><Row l="Established" v={v.yearEstablished} />
            <Row l="Mobile" v={v.phone} /><Row l="Home based" v={v.isHomeBased ? "Yes" : "No"} />
            <Row l="Address" v={[addr?.line1, addr?.city, addr?.state, addr?.pincode].filter(Boolean).join(", ")} />
            <Row l="Description" v={<span className="whitespace-pre-line font-normal">{v.description}</span>} /></dl></Card>
          <Card title="Operations"><dl className="divide-y divide-border">
            <Row l="Delivers" v={v.deliveryOffered === false ? "No" : "Yes"} /><Row l="Pincodes" v={(v.serviceablePincodes ?? []).join(", ")} /><Row l="Radius" v={v.deliveryRadiusKm ? `${v.deliveryRadiusKm} km` : ""} />
            <Row l="Hours" v={v.operating?.openTime ? `${v.operating.openTime} – ${v.operating.closeTime} · ${(v.operating.days ?? []).join(", ")}` : ""} /><Row l="Prep time" v={v.operating?.prepTimeMins ? `${v.operating.prepTimeMins} min` : ""} />
            <Row l="Minimum order" v={v.deliveryTerms?.minOrderValue ? formatINR(v.deliveryTerms.minOrderValue) : ""} /><Row l="Delivery fee" v={v.deliveryTerms?.fee != null ? formatINR(v.deliveryTerms.fee) : "Standard"} />
            <Row l="Dine-in" v={v.dineIn ? v.dineInDetails?.outletAddress || "Yes" : "No"} /><Row l="Pre-orders" v={v.preOrders?.enabled ? `${v.preOrders.leadTimeHours}h lead time` : "No"} /></dl></Card>
          <Card title="Compliance & documents"><dl className="divide-y divide-border">
            <Row l="GST" v={v.gst?.registered ? `${v.gst.gstin ?? ""} ${v.gst.legalName ?? ""}` : v.gst?.willInformIfChanged ? "Not registered (declared)" : "Not answered"} />
            <Row l="PAN" v={v.pan} /><Row l="Business registration" v={v.businessProof?.number} />
            <Row l="100% vegan declared" v={v.vegan?.declared ? "Yes" : "No"} />
            <Row l="Shares premises with non-vegan" v={v.vegan?.handlesNonVegan ? "Yes" : "No"} />
            {v.vegan?.handlesNonVegan && <Row l="Separation practice" v={<span className="font-normal">{v.vegan.crossContactNotes}</span>} />}
            <Row l="Declarations accepted" v={v.declarations?.accepted ? formatDateTime(v.declarations.acceptedAt) : "No"} /></dl>
            <div className="mt-4 flex flex-wrap gap-4"><Doc l="FSSAI certificate" d={fs?.certificate} /><Doc l="GST certificate" d={v.gst?.certificate} /><Doc l="ID proof" d={v.idProof} /><Doc l="Business proof" d={v.businessProof?.document} /><Doc l="Bank proof" d={v.bank?.proof} /></div></Card>
        </div>

        <div className="space-y-6">
          <Card title="FSSAI (required to go live)">
            {v.requiresFssai ? (
              <>
                <dl className="divide-y divide-border"><Row l="Status" v={<StatusBadge status={fs?.status ?? "not_provided"} />} /><Row l="Number" v={fs?.number} /><Row l="Type" v={humanize(fs?.type ?? "")} /><Row l="Valid till" v={fs?.validTill ? formatDate(fs.validTill) : ""} /></dl>
                <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" loading={busy} disabled={!fs?.number || fs.status === "verified"} onClick={() => wrap(() => admin.verifyVendor(v._id, { fssaiStatus: "verified" }), "FSSAI verified. Food listings are live")}><ShieldCheck className="h-4 w-4" />Verify</Button><Button size="sm" variant="outline" disabled={!fs?.number} onClick={() => wrap(() => admin.verifyVendor(v._id, { fssaiStatus: "rejected", note: "Please re-upload a valid FSSAI document" }), "Marked as rejected")}>Reject</Button></div>
                <p className="mt-3 text-xs text-text-muted">Food listings stay hidden from customers until FSSAI is verified.</p>
              </>
            ) : <p className="text-sm text-text-secondary">This vendor does not sell food, so FSSAI is not required.</p>}
          </Card>
          <OfflineDetails key={`${v.fssai?.number}-${v.serviceablePincodes?.join()}`} v={v} onSaved={refetch} />
          <Card title="Badges & commission">
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={!!v.verifiedBadge} onChange={(e) => wrap(() => admin.verifyVendor(v._id, { verifiedBadge: e.target.checked }), "Updated")} className="h-4 w-4 accent-[var(--primary)]" /><BadgeCheck className="h-4 w-4 text-primary" />VegGora Verified</label>
              <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={!!v.veganReviewed} onChange={(e) => wrap(() => admin.verifyVendor(v._id, { veganReviewed: e.target.checked }), "Updated")} className="h-4 w-4 accent-[var(--primary)]" /><Leaf className="h-4 w-4 text-primary" />Vegan compliance reviewed</label>
              <p className="text-xs text-text-muted">Set these only after the relevant review. The vegan badge is Veggora’s own review, not a third-party certificate.</p>
              <div className="flex items-end gap-2 border-t border-border pt-4"><Field label="Commission %" hint={v.commissionRate == null ? "Using the platform default" : undefined} className="flex-1"><Input inputMode="decimal" value={commission ?? (v.commissionRate ?? "")} onChange={(e) => setCommission(e.target.value.replace(/[^\d.]/g, ""))} /></Field><Button size="sm" variant="secondary" className="mb-0.5 h-11" loading={busy} onClick={() => wrap(() => admin.setCommission(v._id, commission === "" || commission == null ? null : Number(commission)), "Commission saved")}>Save</Button></div>
            </div>
          </Card>
          <Card title="Performance"><dl className="divide-y divide-border"><Row l="Dishes" v={`${data.stats?.approvedProducts ?? 0} live / ${data.stats?.products ?? 0}`} /><Row l="Orders" v={data.stats?.orders} /><Row l="Revenue" v={formatINR(data.stats?.revenue ?? 0)} /><Row l="Commission earned" v={formatINR(data.stats?.commission ?? 0)} /><Row l="Balance to pay" v={formatINR(data.stats?.balance ?? 0)} /></dl></Card>
          <Card title="Status history"><ol className="space-y-4">{[...(v.statusHistory ?? [])].reverse().map((h, i) => <li key={i} className="text-sm"><p className="font-bold">{humanize(h.status)}</p>{h.note && <p className="text-text-secondary">{h.note}</p>}<p className="text-xs text-text-muted">{formatDateTime(h.at)}{h.by?.name ? ` · ${h.by.name}` : ""}</p></li>)}</ol></Card>
          <Card title="Internal notes"><ul className="mb-3 space-y-3 text-sm">{(v.adminNotes ?? []).map((n, i) => <li key={i} className="rounded-xl bg-surface-2 p-3">{n.note}<p className="mt-1 text-xs text-text-muted">{n.by?.name} · {formatDateTime(n.at)}</p></li>)}</ul>
            <div className="flex gap-2"><Input value={adminNote} onChange={(e) => setAdminNote(e.target.value)} placeholder="Only admins see this" aria-label="Internal note" /><Button size="sm" variant="secondary" className="h-11" disabled={!adminNote.trim()} onClick={async () => { if (await wrap(() => admin.addVendorNote(v._id, adminNote.trim()), "Note added")) setAdminNote(""); }}>Add</Button></div></Card>
        </div>
      </div>

      <Modal open={!!action} onClose={() => setAction(null)} title={action ? ACTION_LABEL[action] : ""} size="md" footer={<><Button variant="ghost" onClick={() => setAction(null)}>Cancel</Button><Button loading={busy} variant={action === "reject" || action === "suspend" ? "danger" : "primary"} onClick={run}>Confirm</Button></>}>
        <div className="space-y-4">
          <Field label={NEEDS_NOTE.includes(action as Action) ? "Note for the vendor (required)" : "Note for the vendor (optional)"}><Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={action === "request_info" ? "What exactly do you need from them?" : ""} /></Field>
          {action === "request_info" && <Field label="Missing documents or fields (optional)" hint="Comma separated, e.g. fssai, bank proof"><Input value={fields} onChange={(e) => setFields(e.target.value)} /></Field>}
          {action === "approve" && v.requiresFssai && v.fssai?.status !== "verified" && <p className="flex gap-2 rounded-xl bg-warning-light p-3 text-sm text-warning"><ExternalLink className="mt-0.5 h-4 w-4 shrink-0" />FSSAI is not verified yet. The vendor will be approved, but food listings stay hidden until you verify it.</p>}
        </div>
      </Modal>
    </>
  );
}
