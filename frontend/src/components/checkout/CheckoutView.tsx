"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Banknote, Check, CreditCard, MapPin, Plus } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { errorMessage } from "@/src/lib/api";
import { formatINR } from "@/src/lib/format";
import { account, orders } from "@/src/lib/services";
import { openRazorpay } from "@/src/lib/razorpay";
import type { Address, PlacedOrder } from "@/src/lib/types";
import { useCheckoutPreview } from "@/src/hooks/useCheckoutPreview";
import { useHydrated } from "@/src/hooks/useHydrated";
import { useQuery } from "@/src/hooks/useQuery";
import { useSiteConfig } from "@/src/hooks/useSiteData";
import { useAuthStore } from "@/src/store/authStore";
import { useLocationStore } from "@/src/store/locationStore";
import { useCartStore } from "@/src/store/cartStore";
import Button from "@/src/components/ui/Button";
import { Textarea } from "@/src/components/ui/Field";
import { EmptyState, PageLoader, Skeleton } from "@/src/components/ui/Feedback";
import AddressForm from "@/src/components/account/AddressForm";
import CouponBox from "./CouponBox";
import { Shipments, TotalsRows } from "./OrderSummary";

export default function CheckoutView() {
  const router = useRouter();
  const hydrated = useHydrated();
  const { config } = useSiteConfig();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const { setCoupon, clear } = useCartStore.getState();
  const loc = useLocationStore();

  const lines = hydrated ? items : [];
  const { preview, error, couponError, loading, items: cartInput } = useCheckoutPreview(lines, couponCode, !!token && hydrated);
  const addresses = useQuery(() => account.addresses(), [token], { enabled: !!token });
  const [addressId, setAddressId] = useState<string | null>(null);
  const [mode, setMode] = useState<"COD" | "ONLINE">("ONLINE");
  const [notes, setNotes] = useState("");
  const [adding, setAdding] = useState(false);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    if (!addresses.data?.length || addressId) return;
    setAddressId((addresses.data.find((a) => a.isDefault) ?? addresses.data[0])._id);
  }, [addresses.data, addressId]);
  useEffect(() => { if (ready(config) && !config.onlinePaymentsEnabled) setMode("COD"); }, [config]);

  if (!hydrated) return <PageLoader />;
  if (!token || !user) {
    return <div className="container-x py-12"><EmptyState title="Sign in to check out" text="Your cart is saved. Sign in or create an account to place your order." action={<div className="flex gap-3"><Button href="/login?next=/checkout">Sign in</Button><Button href="/register?next=/checkout" variant="outline">Create account</Button></div>} /></div>;
  }
  if (!lines.length) return <div className="container-x py-12"><EmptyState title="Nothing to check out" text="Your cart is empty." action={<Button href="/shop">Browse products</Button>} /></div>;

  const total = preview?.total ?? 0;
  const codBlocked = config.codMaxAmount > 0 && total > config.codMaxAmount;
  const finish = (ids: string[], query = "") => { clear(); router.replace(`/order-success?ids=${ids.join(",")}${query}`); };

  const place = async () => {
    if (!addressId) return toast.error("Choose a delivery address.");
    setPlacing(true);
    try {
      const placed: PlacedOrder = await orders.place({ items: cartInput, addressId, couponCode: couponCode || undefined, paymentMode: mode, notes: notes.trim() || undefined });
      const ids = placed.orders.map((o) => o._id);
      if (mode === "COD" || !placed.payment) return finish(ids);

      const pay = placed.payment;
      const addr = addresses.data?.find((a) => a._id === addressId);
      await openRazorpay({
        key: pay.key, amount: pay.amount, currency: pay.currency, order_id: pay.razorpayOrderId,
        description: `${placed.orders.length} order${placed.orders.length > 1 ? "s" : ""}`,
        prefill: { name: addr?.name ?? user.name, email: user.email, contact: addr?.mobile ?? user.mobile },
        handler: async (r) => {
          try {
            await orders.verifyPayment(r);
            toast.success("Payment successful");
            finish(ids);
          } catch (e) {
            toast.error(`${errorMessage(e)} If money was deducted, it will be refunded automatically.`);
            finish(ids, "&state=verify-failed");
          }
        },
        modal: { ondismiss: () => { toast.info(`Payment not completed. Your order is held for ${config.paymentWindowMinutes} minutes. Pay from My orders.`); finish(ids, "&state=unpaid"); setPlacing(false); } },
        onFailed: (m) => toast.error(`${m}. You can retry from My orders.`),
      });
    } catch (e) { toast.error(errorMessage(e)); }
    finally { setPlacing(false); }
  };

  const box = "rounded-[var(--radius-lg)] border border-border bg-surface p-5 sm:p-6";
  const optionCls = (on: boolean, disabled?: boolean) => cn("flex w-full items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition", on ? "border-primary bg-primary-light/40" : "border-border-strong hover:border-primary/50", disabled && "pointer-events-none opacity-50");

  return (
    <div className="container-x py-8 sm:py-12">
      <h1 className="mb-8 text-4xl font-semibold sm:text-5xl">Checkout</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <section className={box} aria-labelledby="addr-h">
            <div className="mb-4 flex items-center justify-between"><h2 id="addr-h" className="flex items-center gap-2 text-2xl font-semibold"><MapPin className="h-5 w-5 text-primary" />Delivery address</h2><Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />New address</Button></div>
            {addresses.loading && !addresses.data ? <Skeleton className="h-28" /> : !addresses.data?.length ? (
              <EmptyState title="No saved address" text="Add where we should deliver your order." action={<Button onClick={() => setAdding(true)}>Add address</Button>} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Delivery address">
                {addresses.data.map((a) => (
                  <button key={a._id} role="radio" aria-checked={addressId === a._id} onClick={() => setAddressId(a._id)} className={optionCls(addressId === a._id)}>
                    <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", addressId === a._id ? "border-primary bg-primary text-white" : "border-border-strong")}>{addressId === a._id && <Check className="h-3 w-3" />}</span>
                    <span className="min-w-0 text-sm"><span className="flex items-center gap-2 font-bold">{a.name}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold capitalize text-text-secondary">{a.type}</span>{a.isDefault && <span className="rounded-full bg-primary-light px-2 py-0.5 text-[10px] font-bold text-primary">Default</span>}</span>
                      <span className="mt-1 block text-text-secondary">{a.addressLine}{a.landmark ? `, ${a.landmark}` : ""}, {a.city}, {a.state} {a.pincode}</span><span className="mt-0.5 block text-text-muted">Phone {a.mobile}</span></span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className={box} aria-labelledby="pay-h">
            <h2 id="pay-h" className="mb-4 text-2xl font-semibold">Payment</h2>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
              <button role="radio" aria-checked={mode === "ONLINE"} onClick={() => setMode("ONLINE")} className={optionCls(mode === "ONLINE", !config.onlinePaymentsEnabled)}>
                <CreditCard className="mt-0.5 h-5 w-5 text-primary" /><span className="text-sm"><b className="block">Pay online</b><span className="text-text-secondary">UPI, cards, netbanking and wallets via Razorpay.</span></span>
              </button>
              <button role="radio" aria-checked={mode === "COD"} onClick={() => setMode("COD")} className={optionCls(mode === "COD", codBlocked)}>
                <Banknote className="mt-0.5 h-5 w-5 text-primary" /><span className="text-sm"><b className="block">Cash on delivery</b><span className="text-text-secondary">{codBlocked ? `Available up to ${formatINR(config.codMaxAmount)}.` : "Pay in cash when your order arrives."}</span></span>
              </button>
            </div>
            <div className="mt-5"><label className="mb-1.5 block text-[13px] font-semibold">Delivery note (optional)</label><Textarea rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the seller should know?" /></div>
          </section>
        </div>

        <aside className={cn(box, "h-fit space-y-5 lg:sticky lg:top-[170px]")}>
          <h2 className="text-2xl font-semibold">Order summary</h2>
          {loading && !preview ? <Skeleton className="h-48" /> : preview && <Shipments data={preview} />}
          <CouponBox applied={couponCode} error={couponError} onApply={setCoupon} onRemove={() => setCoupon("")} />
          {error && <p className="flex gap-2 rounded-xl bg-error-light p-3 text-sm text-error"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error} <Link href="/cart" className="font-bold underline">Edit cart</Link></p>}
          {preview && <TotalsRows data={preview} />}
          <Button size="lg" full loading={placing} disabled={!preview || !!error || (mode === "COD" && codBlocked) || !addressId} onClick={place}>
            {mode === "ONLINE" ? `Pay ${formatINR(total)}` : `Place order · ${formatINR(total)}`}
          </Button>
          <p className="text-center text-xs text-text-muted">By placing your order you agree to our <Link href="/terms" className="underline">Terms</Link> and <Link href="/returns-refunds" className="underline">Refund policy</Link>.</p>
        </aside>
      </div>

      <AddressForm open={adding} onClose={() => setAdding(false)} defaults={{ name: user.name, mobile: user.mobile ?? "", city: loc.city ?? "", state: loc.state ?? "", pincode: loc.pincode ?? "", isDefault: !addresses.data?.length }} onSaved={(a: Address) => { setAddressId(a._id); addresses.refetch(); }} />
    </div>
  );
}

const ready = (c: { shippingFee: number; freeShippingAbove: number; onlinePaymentsEnabled: boolean }) => c.shippingFee > 0 || c.freeShippingAbove > 0 || !c.onlinePaymentsEnabled;
