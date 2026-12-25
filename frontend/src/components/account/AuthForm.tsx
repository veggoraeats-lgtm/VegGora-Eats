"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Mail } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { getHomePath, useAuthStore } from "@/src/store/authStore";
import Button from "@/src/components/ui/Button";
import { Field, Input } from "@/src/components/ui/Field";
import OtpInput from "@/src/components/ui/OtpInput";

export type AuthMode = "login" | "register" | "vendor-register";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const safePath = (p?: string | null) => (p && p.startsWith("/") && !p.startsWith("//") ? p : undefined);

/** Counts down so the "resend" button cannot be spammed. */
function useCooldown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, () => setLeft(60)] as const;
}

/** Customers and vendors sign in with an emailed code. No passwords to remember. */
function OtpLogin({ register }: { register?: boolean }) {
  const router = useRouter();
  const next = safePath(useSearchParams().get("next"));
  const { sendLoginOtp, verifyLoginOtp } = useAuthStore.getState();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, startCooldown] = useCooldown();

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const mail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(mail)) return toast.error("Enter a valid email address.");
    setBusy(true);
    try {
      const res = await sendLoginOtp(mail);
      setIsNew(res.isNewUser); setSent(true); setOtp(""); startCooldown();
      toast.success("We have emailed you a 6-digit code.");
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) return toast.error("Enter the 6-digit code.");
    if (isNew && name.trim().length < 2) return toast.error("Tell us your name so we can personalise your account.");
    setBusy(true);
    try {
      const { user, vendor } = await verifyLoginOtp(email.trim().toLowerCase(), otp, name.trim() || undefined);
      toast.success(isNew ? "Welcome to Veggora!" : `Welcome back, ${user.name.split(" ")[0]}`);
      if (user.role === "vendor" && vendor && vendor.status !== "approved") toast.info("Continue your vendor application from the dashboard.");
      router.replace(user.role === "customer" ? next ?? "/" : getHomePath(user));
    } catch (err) { toast.error(errorMessage(err)); setOtp(""); }
    finally { setBusy(false); }
  };

  return (
    <>
      <h1 className="text-4xl font-semibold sm:text-5xl">{register ? "Join Veggora" : "Welcome back"}</h1>
      <p className="mt-3 text-text-secondary">{sent ? <>Enter the code we sent to <b className="text-foreground">{email}</b>.</> : "Enter your email and we will send you a one-time code. New here? We will create your account automatically."}</p>

      {!sent ? (
        <form onSubmit={send} className="mt-8 space-y-4" noValidate>
          <Field label="Email address"><Input type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" className="h-13" /></Field>
          <Button type="submit" size="lg" full loading={busy}><Mail className="h-4 w-4" />Send code</Button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-8 space-y-5" noValidate>
          <OtpInput value={otp} onChange={setOtp} autoFocus disabled={busy} />
          {isNew && <Field label="Your name" hint="Shown on orders and receipts."><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} placeholder="Full name" /></Field>}
          <Button type="submit" size="lg" full loading={busy} disabled={otp.length !== 6}>{isNew ? "Create account" : "Verify and sign in"}</Button>
          <div className="flex items-center justify-between text-sm">
            <button type="button" onClick={() => { setSent(false); setOtp(""); }} className="font-semibold text-text-secondary hover:text-foreground">Change email</button>
            <button type="button" disabled={cooldown > 0 || busy} onClick={() => send()} className="font-semibold text-primary disabled:text-text-muted">{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}</button>
          </div>
        </form>
      )}

      <div className="mt-8 space-y-2 text-center text-sm text-text-secondary">
        <p>Own a vegan kitchen? <Link href="/become-a-vendor" className="font-bold text-primary hover:underline">Register as a partner</Link></p>
      </div>
    </>
  );
}

/** Vendor journey, step 1: verify the email and name the business. The full application comes next. */
function VendorSignup() {
  const router = useRouter();
  const { sendOtp, registerVendor } = useAuthStore.getState();
  const [form, setForm] = useState({ storeName: "", ownerName: "", email: "", phone: "", otp: "" });
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, startCooldown] = useCooldown();
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const sendCode = async () => {
    const mail = form.email.trim().toLowerCase();
    if (!EMAIL_RE.test(mail)) return toast.error("Enter a valid email address first.");
    setBusy(true);
    try { await sendOtp(mail, "register"); setSent(true); startCooldown(); toast.success("Verification code sent to your email."); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.storeName.trim().length < 2) return toast.error("Enter your business or brand name.");
    if (form.ownerName.trim().length < 2) return toast.error("Enter the owner's full name.");
    if (form.phone && !/^\d{10}$/.test(form.phone)) return toast.error("Mobile number must be 10 digits.");
    if (form.otp.length !== 6) return toast.error("Enter the 6-digit code from your email.");
    setBusy(true);
    try {
      await registerVendor({ email: form.email.trim().toLowerCase(), otp: form.otp, storeName: form.storeName.trim(), ownerName: form.ownerName.trim(), phone: form.phone || undefined });
      toast.success("Account created. Let’s complete your application.");
      router.replace("/vendor/application");
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <>
      <h1 className="text-4xl font-semibold sm:text-5xl">Partner with Veggora</h1>
      <p className="mt-3 text-text-secondary">Start with the basics. You will complete the rest of your application (address, delivery area, FSSAI) after this, and can save it as a draft anytime.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <Field label="Business / brand name"><Input value={form.storeName} onChange={(e) => set("storeName", e.target.value)} maxLength={80} placeholder="e.g. Green Bowl Kitchen" /></Field>
        <Field label="Owner / authorised person"><Input value={form.ownerName} onChange={(e) => set("ownerName", e.target.value)} maxLength={100} autoComplete="name" placeholder="Full name" /></Field>
        <Field label="Mobile number (optional now)"><Input value={form.phone} inputMode="tel" onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit mobile number" /></Field>
        <Field label="Email address">
          <div className="flex gap-2">
            <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} disabled={sent} autoComplete="email" placeholder="you@business.com" />
            <Button type="button" variant="outline" className="shrink-0" loading={busy && !sent} disabled={cooldown > 0} onClick={sendCode}>{cooldown > 0 ? `${cooldown}s` : sent ? "Resend" : "Send code"}</Button>
          </div>
        </Field>
        {sent && <Field label="Verification code"><OtpInput value={form.otp} onChange={(v) => set("otp", v)} autoFocus /></Field>}
        <Button type="submit" size="lg" full loading={busy && sent} disabled={!sent}>Create my partner account</Button>
      </form>
      <p className="mt-8 text-center text-sm text-text-secondary">Already registered? <Link href="/login" className="font-bold text-primary hover:underline">Sign in</Link></p>
    </>
  );
}

/** Administrators still use an email and password. */
function AdminLogin() {
  const router = useRouter();
  const { login, logout } = useAuthStore.getState();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim()) || !password) return toast.error("Enter your email and password.");
    setBusy(true);
    try {
      const { user } = await login(email.trim().toLowerCase(), password);
      if (user.role !== "admin") { logout(); return toast.error("This account is not an administrator."); }
      router.replace("/admin");
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };
  return (
    <div className="w-full max-w-md">
      <h1 className="text-4xl font-semibold sm:text-5xl">Admin sign in</h1>
      <p className="mt-3 text-text-secondary">Use your administrator account to manage Veggora.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
        <Field label="Password"><div className="relative"><Input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="pr-12" />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-text-muted">{show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button></div></Field>
        <Button type="submit" size="lg" full loading={busy}>Sign in</Button>
      </form>
      <p className="mt-8 text-center text-xs text-text-muted">Restricted area. Authorised administrators only.</p>
    </div>
  );
}

export default function AuthForm({ mode, admin = false }: { mode: AuthMode; admin?: boolean }) {
  return (
    <div className="w-full max-w-md">
      {admin ? <AdminLogin /> : mode === "vendor-register" ? <VendorSignup /> : <OtpLogin register={mode === "register"} />}
    </div>
  );
}
