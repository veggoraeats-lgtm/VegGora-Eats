"use client";

import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { INDIA_STATES } from "@/src/lib/constants";
import { account } from "@/src/lib/services";
import type { Address } from "@/src/lib/types";
import Button from "@/src/components/ui/Button";
import { Field, Input, Select } from "@/src/components/ui/Field";
import Modal from "@/src/components/ui/Modal";

type Draft = Pick<Address, "type" | "name" | "mobile" | "addressLine" | "landmark" | "city" | "district" | "state" | "pincode" | "isDefault">;
const empty: Draft = { type: "home", name: "", mobile: "", addressLine: "", landmark: "", city: "", district: "", state: "", pincode: "", isDefault: false };

export default function AddressForm({ open, onClose, onSaved, address, defaults }: {
  open: boolean; onClose: () => void; onSaved: (a: Address) => void; address?: Address | null; defaults?: Partial<Draft>;
}) {
  // new addresses start pre-filled with what we already know (name, mobile, city, state, pincode)
  const [form, setForm] = useState<Draft>(address ? { ...empty, ...address } : { ...empty, ...defaults });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return toast.error("Enter the receiver's name.");
    if (!/^\d{10}$/.test(form.mobile)) return toast.error("Mobile number must be 10 digits.");
    if (form.addressLine.trim().length < 3) return toast.error("Enter the street address.");
    if (!form.city.trim() || !form.state) return toast.error("Enter city and state.");
    if (!/^\d{6}$/.test(form.pincode)) return toast.error("Pincode must be 6 digits.");
    setBusy(true);
    try {
      const payload = { ...form, landmark: form.landmark || undefined, district: form.district || undefined };
      const saved = address ? await account.updateAddress(address._id, payload) : await account.addAddress(payload);
      toast.success(address ? "Address updated" : "Address saved");
      onSaved(saved);
      onClose();
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={address ? "Edit address" : "Add a new address"} size="lg"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="address-form" loading={busy}>Save address</Button></>}>
      <form id="address-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" /></Field>
        <Field label="Mobile number"><Input value={form.mobile} inputMode="tel" onChange={(e) => set("mobile", e.target.value.replace(/\D/g, "").slice(0, 10))} autoComplete="tel" /></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={form.addressLine} onChange={(e) => set("addressLine", e.target.value)} placeholder="House no., building, street, area" autoComplete="street-address" /></Field>
        <Field label="Landmark (optional)"><Input value={form.landmark ?? ""} onChange={(e) => set("landmark", e.target.value)} /></Field>
        <Field label="City"><Input value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" /></Field>
        <Field label="District (optional)"><Input value={form.district ?? ""} onChange={(e) => set("district", e.target.value)} /></Field>
        <Field label="State"><Select value={form.state} onChange={(e) => set("state", e.target.value)}><option value="">Select state</option>{INDIA_STATES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field label="Pincode"><Input value={form.pincode} inputMode="numeric" onChange={(e) => set("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="postal-code" /></Field>
        <Field label="Address type"><Select value={form.type} onChange={(e) => set("type", e.target.value as Address["type"])}><option value="home">Home</option><option value="office">Office</option><option value="other">Other</option></Select></Field>
        <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm font-semibold"><input type="checkbox" checked={!!form.isDefault} onChange={(e) => set("isDefault", e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />Make this my default address</label>
      </form>
    </Modal>
  );
}
