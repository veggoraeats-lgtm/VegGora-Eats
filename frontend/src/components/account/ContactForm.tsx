"use client";

import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { catalog } from "@/src/lib/services";
import { useAuthStore } from "@/src/store/authStore";
import Button from "@/src/components/ui/Button";
import { Field, Input, Textarea } from "@/src/components/ui/Field";

export default function ContactForm() {
  const user = useAuthStore((s) => s.user);
  const [f, setF] = useState({ name: user?.name ?? "", email: user?.email ?? "", subject: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await catalog.contact(f); setDone(true); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  if (done) return <div className="rounded-[var(--radius-lg)] bg-success-light p-8 text-center"><h2 className="text-2xl font-semibold text-success">Message sent</h2><p className="mt-2 text-text-secondary">Thank you. Our team will reply by email soon.</p></div>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><Input required value={f.name} onChange={(e) => set("name", e.target.value)} /></Field><Field label="Email"><Input type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} /></Field></div>
      <Field label="Subject"><Input required value={f.subject} onChange={(e) => set("subject", e.target.value)} /></Field>
      <Field label="Message"><Textarea required rows={6} value={f.message} onChange={(e) => set("message", e.target.value)} /></Field>
      <Button type="submit" size="lg" loading={busy}>Send message</Button>
    </form>
  );
}
