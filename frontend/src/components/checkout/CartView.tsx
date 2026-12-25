"use client";

import Link from "next/link";
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { formatINR } from "@/src/lib/format";
import { useCheckoutPreview } from "@/src/hooks/useCheckoutPreview";
import { useHydrated } from "@/src/hooks/useHydrated";
import { selectCartSubtotal, useCartStore } from "@/src/store/cartStore";
import { useAuthStore } from "@/src/store/authStore";
import Button from "@/src/components/ui/Button";
import { EmptyState, Spinner } from "@/src/components/ui/Feedback";
import { SmartImage } from "@/src/components/ui/Visuals";
import { FreeShippingBar } from "@/src/components/layout/CartDrawer";
import CouponBox from "./CouponBox";
import { TotalsRows } from "./OrderSummary";

export default function CartView() {
  const hydrated = useHydrated();
  const items = useCartStore((s) => s.items);
  const subtotal = useCartStore(selectCartSubtotal);
  const couponCode = useCartStore((s) => s.couponCode);
  const { setQuantity, remove, setCoupon, clear } = useCartStore.getState();
  const token = useAuthStore((s) => s.token);
  const lines = hydrated ? items : [];
  const { preview, error, couponError, loading } = useCheckoutPreview(lines, couponCode, !!token && hydrated);

  if (!hydrated) return <div className="container-x py-16"><Spinner /></div>;
  if (!lines.length) return <div className="container-x py-10"><EmptyState icon={<ShoppingBag className="h-7 w-7" />} title="Your cart is empty" text="Browse the shop and add a few things you love." action={<Button href="/shop">Continue shopping</Button>} /></div>;

  return (
    <div className="container-x py-8 sm:py-12">
      <div className="mb-8 flex items-end justify-between"><h1 className="text-4xl font-semibold sm:text-5xl">Your cart</h1><button onClick={clear} className="text-sm font-semibold text-text-secondary underline underline-offset-4 hover:text-error">Clear cart</button></div>
      <div className="grid gap-10 lg:grid-cols-[1fr_400px]">
        <div>
          <ul className="divide-y divide-border rounded-[var(--radius-lg)] border border-border bg-surface">
            {lines.map((l) => (
              <li key={`${l.productId}-${l.variantId}`} className="flex gap-4 p-4 sm:gap-5 sm:p-5">
                <Link href={`/product/${l.slug}`} className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-2 sm:h-32 sm:w-28"><SmartImage src={l.image} alt={l.name} className="h-full w-full object-cover" /></Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0"><Link href={`/product/${l.slug}`} className="line-clamp-2 font-semibold hover:text-primary">{l.name}</Link><p className="mt-0.5 text-sm text-text-muted">{l.variantLabel}{l.vendorName ? ` · ${l.vendorName}` : ""}</p></div>
                    <button aria-label={`Remove ${l.name}`} onClick={() => remove(l.productId, l.variantId)} className="h-fit rounded-full p-2 text-text-muted hover:bg-error-light hover:text-error"><Trash2 className="h-[18px] w-[18px]" /></button>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <div className="flex items-center rounded-full border border-border-strong">
                      <button aria-label="Decrease quantity" disabled={l.quantity <= 1} onClick={() => setQuantity(l.productId, l.variantId, l.quantity - 1)} className="p-2.5 hover:text-primary disabled:opacity-30"><Minus className="h-4 w-4" /></button>
                      <span className="w-8 text-center font-semibold">{l.quantity}</span>
                      <button aria-label="Increase quantity" disabled={l.quantity >= l.stock} onClick={() => setQuantity(l.productId, l.variantId, l.quantity + 1)} className="p-2.5 hover:text-primary disabled:opacity-30"><Plus className="h-4 w-4" /></button>
                    </div>
                    <div className="text-right"><p className="font-bold">{formatINR(l.sellingPrice * l.quantity)}</p>{l.price > l.sellingPrice && <p className="text-xs text-text-muted line-through">{formatINR(l.price * l.quantity)}</p>}</div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <aside className="h-fit space-y-5 rounded-[var(--radius-lg)] border border-border bg-surface p-6 lg:sticky lg:top-[170px]">
          <h2 className="text-2xl font-semibold">Order summary</h2>
          <FreeShippingBar subtotal={subtotal} />
          {token ? (
            <CouponBox applied={couponCode} error={couponError} onApply={setCoupon} onRemove={() => setCoupon("")} />
          ) : (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-text-secondary"><Link href="/login?next=/cart" className="font-semibold text-primary">Sign in</Link> to apply a coupon and see delivery charges.</p>
          )}
          {error && <p className="flex gap-2 rounded-xl bg-error-light p-3 text-sm text-error"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          {loading && !preview ? <Spinner /> : <TotalsRows data={preview ?? { subtotal, discount: 0, shippingFee: 0, total: subtotal }} />}
          {!preview && token === null && <p className="text-xs text-text-muted">Delivery is calculated at checkout.</p>}
          <Button href="/checkout" size="lg" full disabled={!!error}>Proceed to checkout</Button>
          <Link href="/shop" className="block text-center text-sm font-semibold text-primary hover:underline">Continue shopping</Link>
        </aside>
      </div>
    </div>
  );
}
