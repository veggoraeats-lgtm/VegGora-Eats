"use client";

import { useState } from "react";
import { CheckCircle2, MapPin, MapPinOff, Search } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { catalog } from "@/src/lib/services";
import type { PincodeInfo } from "@/src/lib/types";
import { useLocationStore } from "@/src/store/locationStore";
import Button from "@/src/components/ui/Button";
import Modal from "@/src/components/ui/Modal";
import { Input } from "@/src/components/ui/Field";

/** Asks for the delivery pincode when the site opens, and again whenever the customer wants to change it. */
export default function PincodePopup() {
  const hydrated = useLocationStore((s) => s.hasHydrated);
  const saved = useLocationStore((s) => s.pincode);
  const popupOpen = useLocationStore((s) => s.popupOpen);
  const { check, choose, closePopup } = useLocationStore.getState();
  const open = hydrated && (!saved || popupOpen);

  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PincodeInfo | null>(null);
  const [email, setEmail] = useState("");

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setResult(null);
    if (!/^[1-9][0-9]{5}$/.test(pin)) return setError("Enter a valid 6-digit pincode.");
    setBusy(true);
    try { setResult(await check(pin)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const reset = () => { setResult(null); setPin(""); setError(null); };
  const notify = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await catalog.subscribe(email.trim()); toast.success("Thanks! We will email you when we reach your area."); setEmail(""); }
    catch (err) { toast.error(errorMessage(err)); }
  };

  return (
    <Modal open={open} onClose={saved ? closePopup : () => {}} size="md" >
      <div className="-mx-6 -mt-5">
        <div className="relative overflow-hidden bg-sidebar px-8 pb-10 pt-9 text-white leaf-pattern">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-ink"><MapPin className="h-6 w-6" /></span>
          <h2 className="mt-5 text-4xl font-semibold leading-tight">Where should we deliver?</h2>
          <p className="mt-2 max-w-sm text-sm text-white/70">Enter your pincode to see vegan restaurants and kitchens that deliver to you.</p>
          {saved && <button onClick={closePopup} className="absolute right-4 top-4 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">Close</button>}
        </div>

        <div className="px-8 pb-8 pt-6">
          {!result && (
            <form onSubmit={lookup} noValidate>
              <label htmlFor="pin" className="mb-2 block text-[13px] font-bold">Pincode</label>
              <div className="flex gap-2">
                <Input id="pin" autoFocus value={pin} inputMode="numeric" autoComplete="postal-code" placeholder="e.g. 226001" aria-invalid={!!error}
                  onChange={(e) => { setPin(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(null); }}
                  className="h-13 text-lg font-bold tracking-[0.25em]" />
                <Button type="submit" size="lg" loading={busy} className="shrink-0"><Search className="h-4 w-4" />Check</Button>
              </div>
              {error && <p className="mt-2 text-sm text-error" role="alert">{error}</p>}
              <p className="mt-4 text-xs text-text-muted">We only use your pincode to show what is available near you.</p>
            </form>
          )}

          {result?.serviceable && (
            <div className="anim-pop text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success-light text-success"><CheckCircle2 className="h-9 w-9" /></span>
              <h3 className="mt-4 text-2xl font-semibold">We deliver to {result.city ?? result.pincode}</h3>
              <p className="mt-1 text-text-secondary">{result.restaurantCount} {result.restaurantCount === 1 ? "kitchen delivers" : "kitchens deliver"} to {result.pincode}.</p>
              <Button size="lg" full className="mt-6" onClick={() => choose(result)}>Start exploring</Button>
              <button onClick={reset} className="mt-3 text-sm font-semibold text-primary hover:underline">Use a different pincode</button>
            </div>
          )}

          {result && !result.serviceable && (
            <div className="anim-pop text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-warning-light text-warning"><MapPinOff className="h-8 w-8" /></span>
              <h3 className="mt-4 text-2xl font-semibold">Not available here yet</h3>
              <p className="mt-1 text-text-secondary">This service is not available for this location ({result.city ? `${result.city}, ` : ""}{result.pincode}).</p>
              <form onSubmit={notify} className="mt-5 flex gap-2 text-left">
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email me when you arrive" aria-label="Email" />
                <Button type="submit" variant="outline" className="shrink-0">Notify me</Button>
              </form>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Button full onClick={reset}>Try another pincode</Button>
                <Button full variant="ghost" onClick={() => choose(result)}>Continue anyway</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
