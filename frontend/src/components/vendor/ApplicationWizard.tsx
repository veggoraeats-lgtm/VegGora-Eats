"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Lock, Save } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { errorMessage } from "@/src/lib/api";
import { catalog, vendor as vendorApi } from "@/src/lib/services";
import type { Completeness, VendorProfile } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import { useAuthStore } from "@/src/store/authStore";
import Button from "@/src/components/ui/Button";
import { Field, Input, Select, Switch, Textarea } from "@/src/components/ui/Field";
import { ErrorState, PageLoader, StatusBadge } from "@/src/components/ui/Feedback";
import ImageUploader, { DocUploader } from "@/src/components/panel/ImageUploader";
import { Card, PageHeader } from "@/src/components/panel/PanelUI";
import { ChipSelect, Grid, Section, TagInput, Toggle, getIn, setIn } from "./formKit";

const ACTIVITIES = ["restaurant", "cafe", "bakery", "home_chef", "cloud_kitchen", "daily_essentials", "other"] as const;
const ACTIVITY_LABELS: Record<string, string> = { restaurant: "Restaurant", cafe: "Café", bakery: "Bakery", home_chef: "Home chef / baker", cloud_kitchen: "Cloud kitchen", daily_essentials: "Daily essentials / packaged", other: "Other" };
const FOOD = ["restaurant", "cafe", "bakery", "home_chef", "cloud_kitchen"];
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const STEPS = ["Business", "Contact & location", "Operations", "Compliance", "Bank details", "Review & submit"];
const SECTION_STEP: Record<string, number> = { business: 0, contact: 1, operations: 2, compliance: 3, declarations: 5 };
const EDITABLE = ["draft", "more_info", "approved", "compliance_expired"];
const DECLARATIONS = [
  "The information and documents I have submitted are accurate and up to date.",
  "I will list only products that comply with applicable laws and Veggora’s platform policies.",
  "All products I list as vegan are free from animal-derived ingredients, including dairy, eggs, honey, meat and fish.",
  "I will disclose possible cross-contact with non-vegan ingredients and follow the separation practices I describe.",
  "I will tell Veggora before making material changes to recipes, ingredients, suppliers or product composition.",
  "I will maintain every licence and registration that applies to my business and update expired or changed details promptly.",
  "I agree to Veggora’s vendor terms, platform policies, payment and payout terms, and cancellation and refund policies.",
];
const KEYS = ["storeName", "ownerName", "description", "activities", "sellsPackagedFood", "constitution", "yearEstablished", "logo", "banner", "cuisines", "website", "social", "phone", "orderContact", "address", "location", "isHomeBased", "deliveryOffered", "pickupOffered", "dineIn", "dineInDetails", "serviceablePincodes", "deliveryRadiusKm", "deliveryTerms", "operating", "preOrders", "cancellationPolicy", "pan", "idProof", "gst", "businessProof", "fssai", "vegan", "bank", "declarations"] as const;

/** Drops empty strings (the API treats them as invalid) and server-only fields before saving. */
function payloadOf(form: VendorProfile) {
  const clean = (v: unknown): unknown => {
    if (Array.isArray(v)) return v;
    if (v && typeof v === "object") {
      if ("url" in (v as object)) return v;
      return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, clean(x)]).filter(([, x]) => x !== "" && x !== undefined));
    }
    return v;
  };
  const out: Record<string, unknown> = {};
  for (const k of KEYS) { const v = (form as unknown as Record<string, unknown>)[k]; if (v !== undefined && v !== "") out[k] = clean(v); }
  if (out.fssai) { const f = out.fssai as Record<string, unknown>; delete f.status; delete f.note; delete f.verifiedAt; if (typeof f.validTill === "string") f.validTill = f.validTill.slice(0, 10); }
  if (out.location) { const l = out.location as Record<string, unknown>; if (l.lat == null || l.lng == null) delete l.lat, delete l.lng; }
  return out;
}

export default function ApplicationWizard() {
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const { data, error, loading, refetch } = useQuery(() => vendorApi.application(), []);
  const [form, setForm] = useState<VendorProfile | null>(null);
  const [comp, setComp] = useState<Completeness | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState<"save" | "submit" | null>(null);

  useEffect(() => { if (data && !form) { setForm(data.vendor); setComp(data.completeness); } }, [data, form]);

  const set = (path: string, value: unknown) => setForm((f) => (f ? setIn(f, path, value) : f));
  const val = <T,>(path: string, fallback: T) => ((form && getIn(form, path)) ?? fallback) as T;
  const editable = !!form && EDITABLE.includes(form.status);
  const needsFssai = useMemo(() => !!form && (form.sellsPackagedFood || (form.activities ?? []).some((a) => FOOD.includes(a))), [form]);

  const save = async (silent = false) => {
    if (!form) return false;
    setBusy("save");
    try {
      const res = await vendorApi.saveApplication(payloadOf(form));
      setForm(res.vendor); setComp(res.completeness); refreshProfile().catch(() => {});
      if (!silent) toast.success("Draft saved");
      return true;
    } catch (e) { toast.error(errorMessage(e)); return false; }
    finally { setBusy(null); }
  };

  const go = async (n: number) => { if (editable && !(await save(true))) return; setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const submit = async () => {
    if (!(await save(true))) return;
    setBusy("submit");
    try {
      const res = await vendorApi.submitApplication();
      setForm(res.vendor); setComp(res.completeness); refreshProfile().catch(() => {});
      toast.success("Application submitted. We will review it shortly.");
    } catch (e) { toast.error(errorMessage(e)); }
    finally { setBusy(null); }
  };

  const lookupPincode = async (pin: string) => {
    if (!/^[1-9][0-9]{5}$/.test(pin)) return;
    try {
      const info = await catalog.pincode(pin);
      setForm((f) => { if (!f) return f; let n = f; if (!f.address?.city && info.city) n = setIn(n, "address.city", info.city); if (!f.address?.state && info.state) n = setIn(n, "address.state", info.state); if (!(f.serviceablePincodes ?? []).length) n = setIn(n, "serviceablePincodes", [pin]); return n; });
    } catch { /* the server fills these in on save as well */ }
  };

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState message={error} onRetry={refetch} />;
  if (!form || !comp) return null;

  const pendingRequest = form.infoRequests?.filter((r) => !r.resolvedAt).at(-1);
  const submitted = ["submitted", "under_review"].includes(form.status);

  return (
    <>
      <PageHeader title="Partner application" text="One form for every kind of kitchen. Save a draft any time and come back." actions={<StatusBadge status={form.status} />} />

      {pendingRequest && <div className="mb-6 flex gap-3 rounded-2xl border border-warning/30 bg-warning-light p-5"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" /><div><p className="font-bold text-warning">The review team needs more information</p><p className="mt-1 text-sm text-text-secondary">{pendingRequest.note}</p>{!!pendingRequest.fields?.length && <p className="mt-1 text-xs text-text-muted">Concerning: {pendingRequest.fields.join(", ")}</p>}</div></div>}
      {!editable && <div className="mb-6 flex gap-3 rounded-2xl border border-border bg-surface-2 p-5"><Lock className="mt-0.5 h-5 w-5 shrink-0 text-text-secondary" /><div><p className="font-bold">{submitted ? "Your application is being reviewed" : `Your application is ${form.status.replace(/_/g, " ")}`}</p><p className="mt-1 text-sm text-text-secondary">{form.statusReason || "It cannot be edited right now. We will email you if we need anything."}</p></div></div>}

      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Application steps" className="no-scrollbar flex gap-2 overflow-x-auto lg:sticky lg:top-24 lg:h-fit lg:flex-col lg:gap-1">
          {STEPS.map((label, i) => {
            const missing = comp.missing.filter((m) => (SECTION_STEP[m.section] ?? 5) === i).length;
            return (
              <button key={label} onClick={() => go(i)} aria-current={step === i ? "step" : undefined}
                className={cn("flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition", step === i ? "bg-primary text-white" : "hover:bg-surface-2")}>
                <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs", step === i ? "bg-white/20" : i < 5 && missing === 0 ? "bg-success text-white" : "bg-surface-3")}>{i < 5 && missing === 0 && step !== i ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                {label}{missing > 0 && step !== i && <span className="ml-auto rounded-full bg-berry px-1.5 text-[10px] text-white">{missing}</span>}
              </button>
            );
          })}
        </nav>

        <Card>
          <fieldset disabled={!editable} className="min-w-0 border-0 p-0">
            {step === 0 && (
              <Section title="Your business" text="Tell customers who you are. You can pick more than one activity.">
                <Grid>
                  <Field label="Business / brand name"><Input value={val("storeName", "")} onChange={(e) => set("storeName", e.target.value)} maxLength={80} /></Field>
                  <Field label="Owner / authorised contact"><Input value={val("ownerName", "")} onChange={(e) => set("ownerName", e.target.value)} maxLength={100} /></Field>
                </Grid>
                <Field label="What do you do? (select all that apply)"><ChipSelect options={ACTIVITIES} labels={ACTIVITY_LABELS} value={val("activities", [])} onChange={(v) => set("activities", v)} /></Field>
                {(val<string[]>("activities", []).includes("daily_essentials") || val("sellsPackagedFood", false)) && (
                  <Toggle checked={val("sellsPackagedFood", false)} onChange={(v) => set("sellsPackagedFood", v)} label="I sell packaged food" hint="Packaged food needs an FSSAI registration or licence, as for restaurants." />
                )}
                <Field label="Describe your business" hint="What makes your food or products special?"><Textarea value={val("description", "")} onChange={(e) => set("description", e.target.value)} maxLength={2000} rows={5} /></Field>
                <Grid>
                  <Field label="Business constitution"><Select value={val("constitution", "")} onChange={(e) => set("constitution", e.target.value)}><option value="">Select</option><option value="individual">Individual / sole proprietor</option><option value="partnership">Partnership</option><option value="llp">LLP</option><option value="company">Private limited / company</option><option value="other">Other</option></Select></Field>
                  <Field label="Year established (optional)"><Input inputMode="numeric" value={val("yearEstablished", "")} onChange={(e) => set("yearEstablished", e.target.value ? Number(e.target.value.replace(/\D/g, "").slice(0, 4)) : undefined)} placeholder="e.g. 2021" /></Field>
                </Grid>
                <Field label="Cuisines (optional)" hint="Press Enter after each one, e.g. North Indian, Desserts."><TagInput value={val("cuisines", [])} onChange={(v) => set("cuisines", v)} placeholder="Add a cuisine" max={12} /></Field>
                <div className="grid gap-6 sm:grid-cols-2">
                  <ImageUploader label="Logo" max={1} folder="stores" value={form.logo ? [form.logo] : []} onChange={(v) => set("logo", v[0] ?? null)} />
                  <ImageUploader label="Cover image" max={1} folder="stores" value={form.banner ? [form.banner] : []} onChange={(v) => set("banner", v[0] ?? null)} />
                </div>
                <Grid>
                  <Field label="Website (optional)"><Input value={val("website", "")} onChange={(e) => set("website", e.target.value)} placeholder="https://" /></Field>
                  <Field label="Instagram (optional)"><Input value={val("social.instagram", "")} onChange={(e) => set("social.instagram", e.target.value)} placeholder="@yourkitchen" /></Field>
                </Grid>
              </Section>
            )}

            {step === 1 && (
              <Section title="Contact & location" text="Where you prepare and dispatch from. Your pincode fills in city and state.">
                <Grid>
                  <Field label="Mobile number"><Input inputMode="tel" value={val("phone", "")} onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit number" /></Field>
                  <Field label="Contact for order issues" hint="Leave blank to use your mobile number."><Input inputMode="tel" value={val("orderContact", "")} onChange={(e) => set("orderContact", e.target.value.replace(/\D/g, "").slice(0, 10))} /></Field>
                </Grid>
                <Toggle checked={val("isHomeBased", false)} onChange={(v) => set("isHomeBased", v)} label="I run a home kitchen or home bakery" hint="No shop-front or commercial storefront is required." />
                <Field label={val("isHomeBased", false) ? "Home kitchen address" : "Business / preparation address"}><Input value={val("address.line1", "")} onChange={(e) => set("address.line1", e.target.value)} placeholder="House / shop no., building, street, area" /></Field>
                <Grid>
                  <Field label="Landmark (optional)"><Input value={val("address.landmark", "")} onChange={(e) => set("address.landmark", e.target.value)} /></Field>
                  <Field label="Pincode"><Input inputMode="numeric" value={val("address.pincode", "")} onChange={(e) => { const p = e.target.value.replace(/\D/g, "").slice(0, 6); set("address.pincode", p); if (p.length === 6) lookupPincode(p); }} placeholder="6 digits" /></Field>
                  <Field label="City"><Input value={val("address.city", "")} onChange={(e) => set("address.city", e.target.value)} /></Field>
                  <Field label="State"><Input value={val("address.state", "")} onChange={(e) => set("address.state", e.target.value)} /></Field>
                </Grid>
                <Field label="Google Maps link (optional)" hint="Helps customers find you."><Input value={val("location.mapUrl", "")} onChange={(e) => set("location.mapUrl", e.target.value)} placeholder="https://maps.google.com/..." /></Field>
              </Section>
            )}

            {step === 2 && (
              <Section title="Operations" text="How and when you serve customers.">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Toggle checked={val("deliveryOffered", true)} onChange={(v) => set("deliveryOffered", v)} label="Delivery" />
                  <Toggle checked={val("pickupOffered", false)} onChange={(v) => set("pickupOffered", v)} label="Pickup" />
                  <Toggle checked={val("dineIn", false)} onChange={(v) => set("dineIn", v)} label="Dine-in" />
                </div>
                {val("dineIn", false) && (
                  <Grid>
                    <Field label="Outlet address"><Input value={val("dineInDetails.outletAddress", "")} onChange={(e) => set("dineInDetails.outletAddress", e.target.value)} /></Field>
                    <Field label="Seating capacity (optional)"><Input inputMode="numeric" value={val("dineInDetails.seating", "")} onChange={(e) => set("dineInDetails.seating", Number(e.target.value.replace(/\D/g, "")) || undefined)} /></Field>
                    <Switch checked={val("dineInDetails.reservations", false)} onChange={(v) => set("dineInDetails.reservations", v)} label="Accepts table reservations" />
                  </Grid>
                )}
                {val("deliveryOffered", true) && (
                  <div className="space-y-5 rounded-2xl bg-surface-2/60 p-5">
                    <Field label="Pincodes you deliver to" hint="Customers in these pincodes will see your menu. Press Enter after each."><TagInput value={val("serviceablePincodes", [])} onChange={(v) => set("serviceablePincodes", v)} validate={(p) => /^[1-9][0-9]{5}$/.test(p)} placeholder="e.g. 226001" /></Field>
                    <Grid>
                      <Field label="Delivery radius (km)" hint="Optional. Also serves nearby pincodes within this distance."><Input inputMode="decimal" value={val("deliveryRadiusKm", "")} onChange={(e) => set("deliveryRadiusKm", Number(e.target.value.replace(/[^\d.]/g, "")) || 0)} /></Field>
                      <Field label="Minimum order value (₹)"><Input inputMode="numeric" value={val("deliveryTerms.minOrderValue", "")} onChange={(e) => set("deliveryTerms.minOrderValue", Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
                      <Field label="Delivery fee (₹)" hint="Leave blank for the standard fee."><Input inputMode="numeric" value={val("deliveryTerms.fee", "")} onChange={(e) => set("deliveryTerms.fee", e.target.value === "" ? null : Number(e.target.value.replace(/\D/g, "")))} /></Field>
                      <Field label="Delivery timings (optional)"><Input value={val("deliveryTerms.timings", "")} onChange={(e) => set("deliveryTerms.timings", e.target.value)} placeholder="e.g. 10 am to 10 pm" /></Field>
                    </Grid>
                  </div>
                )}
                <div className="space-y-5">
                  <Field label="Operating days">
                    <div className="flex flex-wrap items-center gap-2"><ChipSelect options={DAYS} value={val("operating.days", [])} onChange={(v) => set("operating.days", v)} />
                      <button type="button" onClick={() => set("operating.days", [...DAYS])} className="text-xs font-semibold text-primary underline">Every day</button></div>
                  </Field>
                  <Grid>
                    <Field label="Opens at"><Input type="time" value={val("operating.openTime", "")} onChange={(e) => set("operating.openTime", e.target.value)} /></Field>
                    <Field label="Closes at"><Input type="time" value={val("operating.closeTime", "")} onChange={(e) => set("operating.closeTime", e.target.value)} /></Field>
                    <Field label="Typical preparation time (minutes)"><Input inputMode="numeric" value={val("operating.prepTimeMins", "")} onChange={(e) => set("operating.prepTimeMins", Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
                    <div className="self-end pb-2"><Switch checked={val("operating.acceptingOrders", true)} onChange={(v) => set("operating.acceptingOrders", v)} label="Currently accepting orders" /></div>
                  </Grid>
                </div>
                <Toggle checked={val("preOrders.enabled", false)} onChange={(v) => set("preOrders.enabled", v)} label="I take pre-orders / custom orders" hint="For example custom cakes or catering." />
                {val("preOrders.enabled", false) && (
                  <Grid>
                    <Field label="Lead time (hours)"><Input inputMode="numeric" value={val("preOrders.leadTimeHours", "")} onChange={(e) => set("preOrders.leadTimeHours", Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
                    <Field label="Order cut-off time"><Input type="time" value={val("preOrders.cutoffTime", "")} onChange={(e) => set("preOrders.cutoffTime", e.target.value)} /></Field>
                    <Field label="Customisation notes"><Textarea rows={2} value={val("preOrders.notes", "")} onChange={(e) => set("preOrders.notes", e.target.value)} /></Field>
                  </Grid>
                )}
                <Field label="Cancellation & refund rules (optional)"><Textarea rows={3} value={val("cancellationPolicy", "")} onChange={(e) => set("cancellationPolicy", e.target.value)} /></Field>
              </Section>
            )}

            {step === 3 && (
              <Section title="Compliance" text="We only ask for what applies to your business. Documents are visible to authorised Veggora admins only.">
                {needsFssai ? (
                  <div className="space-y-5 rounded-2xl border border-border p-5">
                    <div><p className="font-bold">FSSAI registration / licence</p><p className="text-sm text-text-secondary">Required for food businesses. You can save a draft without it, but your food listings stay hidden until we verify it.{form.fssai?.status && form.fssai.status !== "not_provided" && <> Status: <StatusBadge status={form.fssai.status} /></>}</p></div>
                    <Grid>
                      <Field label="FSSAI number (14 digits)"><Input inputMode="numeric" value={val("fssai.number", "")} onChange={(e) => set("fssai.number", e.target.value.replace(/\D/g, "").slice(0, 14))} /></Field>
                      <Field label="Type"><Select value={val("fssai.type", "")} onChange={(e) => set("fssai.type", e.target.value)}><option value="">Select</option><option value="registration">Registration</option><option value="state_licence">State licence</option><option value="central_licence">Central licence</option></Select></Field>
                      <Field label="Valid till"><Input type="date" value={String(val("fssai.validTill", "")).slice(0, 10)} onChange={(e) => set("fssai.validTill", e.target.value)} /></Field>
                    </Grid>
                    <DocUploader label="FSSAI certificate" value={form.fssai?.certificate} onChange={(d) => set("fssai.certificate", d)} />
                  </div>
                ) : <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-text-secondary">Select a food activity in the Business step to see FSSAI fields.</p>}

                <div className="space-y-4 rounded-2xl border border-border p-5">
                  <p className="font-bold">Are you GST registered?</p>
                  <div className="flex gap-3">{[true, false].map((yes) => <button key={String(yes)} type="button" aria-pressed={val("gst.registered", false) === yes} onClick={() => set("gst.registered", yes)} className={cn("rounded-full border px-6 py-2 text-sm font-semibold", val("gst.registered", false) === yes ? "border-primary bg-primary text-white" : "border-border-strong")}>{yes ? "Yes" : "No"}</button>)}</div>
                  {val("gst.registered", false) ? (
                    <><Grid><Field label="GSTIN"><Input value={val("gst.gstin", "")} onChange={(e) => set("gst.gstin", e.target.value.toUpperCase().slice(0, 15))} /></Field><Field label="Legal name"><Input value={val("gst.legalName", "")} onChange={(e) => set("gst.legalName", e.target.value)} /></Field></Grid>
                      <DocUploader label="GST certificate" value={form.gst?.certificate} onChange={(d) => set("gst.certificate", d)} /></>
                  ) : <Toggle checked={val("gst.willInformIfChanged", false)} onChange={(v) => set("gst.willInformIfChanged", v)} label="I will inform Veggora if my GST status changes or registration becomes applicable." />}
                </div>

                <Grid>
                  <Field label="PAN (recommended)"><Input value={val("pan", "")} onChange={(e) => set("pan", e.target.value.toUpperCase().slice(0, 10))} placeholder="ABCDE1234F" /></Field>
                  <Field label="Business registration (optional)" hint="Udyam, Shop & Establishment, incorporation, etc."><Input value={val("businessProof.number", "")} onChange={(e) => set("businessProof.number", e.target.value)} placeholder="Registration number" /></Field>
                </Grid>

                <div className="space-y-4 rounded-2xl border border-border p-5">
                  <p className="font-bold">Vegan compliance</p>
                  <Toggle checked={val("vegan.declared", false)} onChange={(v) => set("vegan.declared", v)} label="Everything I list is 100% vegan" hint="No meat, fish, eggs, dairy, honey or any animal-derived ingredient, including sauces, toppings, fillings, garnishes and processing aids." />
                  <Toggle checked={val("vegan.handlesNonVegan", false)} onChange={(v) => set("vegan.handlesNonVegan", v)} label="Non-vegan items are handled at the same premises" hint="Be upfront. Explain how you keep things separate." />
                  {val("vegan.handlesNonVegan", false) && <Field label="How do you separate ingredients, storage, equipment and preparation?"><Textarea rows={3} value={val("vegan.crossContactNotes", "")} onChange={(e) => set("vegan.crossContactNotes", e.target.value)} /></Field>}
                  <Field label="Third-party vegan certification (optional)"><Input value={val("vegan.certification.name", "")} onChange={(e) => set("vegan.certification.name", e.target.value)} placeholder="Certifying body" /></Field>
                </div>
              </Section>
            )}

            {step === 4 && (
              <Section title="Bank details" text="Needed before your first payout. You can add these later.">
                <Grid>
                  <Field label="Account holder name"><Input value={val("bank.accountHolder", "")} onChange={(e) => set("bank.accountHolder", e.target.value)} /></Field>
                  <Field label="Bank name"><Input value={val("bank.bankName", "")} onChange={(e) => set("bank.bankName", e.target.value)} /></Field>
                  <Field label="Account number"><Input inputMode="numeric" value={val("bank.accountNumber", "")} onChange={(e) => set("bank.accountNumber", e.target.value.replace(/\D/g, ""))} /></Field>
                  <Field label="IFSC"><Input value={val("bank.ifsc", "")} onChange={(e) => set("bank.ifsc", e.target.value.toUpperCase().slice(0, 11))} /></Field>
                  <Field label="UPI ID (optional)"><Input value={val("bank.upi", "")} onChange={(e) => set("bank.upi", e.target.value)} /></Field>
                </Grid>
                <DocUploader label="Cancelled cheque / bank proof (optional)" value={form.bank?.proof} onChange={(d) => set("bank.proof", d)} />
              </Section>
            )}

            {step === 5 && (
              <Section title="Review & submit">
                {comp.missing.length > 0 ? (
                  <div className="rounded-2xl border border-warning/30 bg-warning-light p-5"><p className="font-bold text-warning">{comp.missing.length} required {comp.missing.length === 1 ? "detail is" : "details are"} missing</p>
                    <ul className="mt-3 space-y-1.5 text-sm">{comp.missing.map((m) => <li key={m.field}><button type="button" onClick={() => go(SECTION_STEP[m.section] ?? 0)} className="text-left font-semibold text-primary underline-offset-2 hover:underline">{m.label}</button></li>)}</ul></div>
                ) : <p className="flex items-center gap-2 rounded-2xl bg-success-light p-4 text-sm font-semibold text-success"><CheckCircle2 className="h-5 w-5" />Everything required is filled in.</p>}
                {comp.activationBlockers.length > 0 && <div className="rounded-2xl bg-surface-2 p-5 text-sm"><p className="font-bold">To go live after approval</p><ul className="mt-2 list-disc space-y-1 pl-5 text-text-secondary">{comp.activationBlockers.map((b) => <li key={b}>{b}</li>)}</ul></div>}
                <div><p className="mb-3 font-bold">Vendor declarations</p><ul className="space-y-2 text-sm text-text-secondary">{DECLARATIONS.map((d) => <li key={d} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{d}</li>)}</ul></div>
                <Toggle checked={val("declarations.accepted", false)} onChange={(v) => set("declarations.accepted", v)} label="I confirm and agree to all the declarations above" />
              </Section>
            )}
          </fieldset>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
            <Button variant="ghost" disabled={step === 0} onClick={() => go(step - 1)}><ArrowLeft className="h-4 w-4" />Back</Button>
            <div className="flex flex-wrap gap-2">
              {editable && <Button variant="outline" loading={busy === "save"} onClick={() => save()}><Save className="h-4 w-4" />Save draft</Button>}
              {step < 5 ? <Button onClick={() => go(step + 1)}>Next<ArrowRight className="h-4 w-4" /></Button>
                : editable && ["draft", "more_info"].includes(form.status) && <Button loading={busy === "submit"} disabled={!comp.canSubmit} onClick={submit}>Submit application</Button>}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
