"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { admin } from "@/src/lib/services";
import Button from "@/src/components/ui/Button";
import { Field, Input } from "@/src/components/ui/Field";
import { Card, PageHeader } from "@/src/components/panel/PanelUI";
import { ChipSelect, Grid } from "@/src/components/vendor/formKit";

const ACT = ["restaurant", "cafe", "bakery", "home_chef", "cloud_kitchen", "daily_essentials", "other"] as const;

export default function NewVendor() {
  const router = useRouter();
  const [f, setF] = useState({ storeName: "", ownerName: "", email: "", phone: "", pincode: "", addressLine: "" });
  const [activities, setActivities] = useState<string[]>(["restaurant"]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activities.length) return toast.error("Choose at least one business activity.");
    setBusy(true);
    try { const v = await admin.createVendor({ ...f, phone: f.phone || undefined, activities }); toast.success("Vendor created"); router.push(`/admin/vendors/${v._id}`); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl">
      <PageHeader title="Add a vendor" text="For kitchens you onboard yourself. They are approved immediately and can sign in with an email code to complete their details. Food kitchens stay hidden until you verify their FSSAI." />
      <Card><div className="space-y-5">
        <Grid><Field label="Business / brand name"><Input value={f.storeName} onChange={(e) => set("storeName", e.target.value)} required /></Field><Field label="Owner name"><Input value={f.ownerName} onChange={(e) => set("ownerName", e.target.value)} required /></Field>
          <Field label="Email (they sign in with this)"><Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required /></Field><Field label="Mobile (optional)"><Input value={f.phone} inputMode="tel" onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} /></Field></Grid>
        <Field label="Business activity"><ChipSelect options={ACT} value={activities} onChange={setActivities} /></Field>
        <Grid><Field label="Address"><Input value={f.addressLine} onChange={(e) => set("addressLine", e.target.value)} required /></Field><Field label="Pincode"><Input inputMode="numeric" value={f.pincode} onChange={(e) => set("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))} required /></Field></Grid>
        <Button type="submit" size="lg" loading={busy}>Create vendor</Button>
      </div></Card>
    </form>
  );
}
