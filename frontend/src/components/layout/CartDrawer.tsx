"use client";

import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2, Truck } from "lucide-react";
import { formatINR } from "@/src/lib/format";
import { useSiteConfig } from "@/src/hooks/useSiteData";
import { useHydrated } from "@/src/hooks/useHydrated";
import { selectCartSubtotal, useCartStore } from "@/src/store/cartStore";
import { useUiStore } from "@/src/store/uiStore";
import Modal from "@/src/components/ui/Modal";
import Button from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/Feedback";
import { SmartImage } from "@/src/components/ui/Visuals";

export function FreeShippingBar({ subtotal }: { subtotal: number }) {
  const { config } = useSiteConfig();
  if (!config.freeShippingAbove) return null;
  const left = config.freeShippingAbove - subtotal;
  const pct = Math.min(100, (subtotal / config.freeShippingAbove) * 100);
  return (
    <div className="rounded-2xl bg-primary-light/60 p-3.5">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-primary">
        <Truck className="h-4 w-4" />
        {left > 0 ? `Add ${formatINR(left)} more for free delivery` : "You have unlocked free delivery"}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export default function CartDrawer() {
  const open = useUiStore((s) => s.cartOpen);
  const setOpen = useUiStore((s) => s.setCartOpen);
  const hydrated = useHydrated();
  const items = useCartStore((s) => s.items);
  const subtotal = useCartStore(selectCartSubtotal);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const remove = useCartStore((s) => s.remove);
  const lines = hydrated ? items : [];
  const close = () => setOpen(false);

  return (
    <Modal open={open} onClose={close} side="right" title={`Your cart${lines.length ? ` (${lines.reduce((n, i) => n + i.quantity, 0)})` : ""}`}
      footer={lines.length ? (
        <div className="w-full space-y-3">
          <div className="flex items-baseline justify-between"><span className="text-text-secondary">Subtotal</span><span className="text-xl font-bold">{formatINR(subtotal)}</span></div>
          <p className="text-xs text-text-muted">Delivery and coupons are calculated at checkout.</p>
          <Button href="/checkout" full size="lg" onClick={close}>Checkout</Button>
          <Button href="/cart" variant="outline" full onClick={close}>View full cart</Button>
        </div>
      ) : undefined}>
      {!lines.length ? (
        <EmptyState icon={<ShoppingBag className="h-7 w-7" />} title="Your cart is empty" text="Add a few things you love and they will wait for you here." action={<Button href="/shop" onClick={close}>Start shopping</Button>} />
      ) : (
        <div className="space-y-5">
          <FreeShippingBar subtotal={subtotal} />
          <ul className="divide-y divide-border">
            {lines.map((l) => (
              <li key={`${l.productId}-${l.variantId}`} className="flex gap-3.5 py-4 first:pt-0">
                <Link href={`/product/${l.slug}`} onClick={close} className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-2"><SmartImage src={l.image} alt={l.name} className="h-full w-full object-cover" /></Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link href={`/product/${l.slug}`} onClick={close} className="line-clamp-2 text-sm font-semibold hover:text-primary">{l.name}</Link>
                  <p className="text-xs text-text-muted">{l.variantLabel}{l.vendorName ? ` · ${l.vendorName}` : ""}</p>
                  <div className="mt-auto flex items-center justify-between pt-2">
                    <div className="flex items-center rounded-full border border-border-strong">
                      <button aria-label="Decrease quantity" onClick={() => (l.quantity > 1 ? setQuantity(l.productId, l.variantId, l.quantity - 1) : remove(l.productId, l.variantId))} className="p-2 hover:text-primary"><Minus className="h-3.5 w-3.5" /></button>
                      <span className="w-6 text-center text-sm font-semibold">{l.quantity}</span>
                      <button aria-label="Increase quantity" disabled={l.quantity >= l.stock} onClick={() => setQuantity(l.productId, l.variantId, l.quantity + 1)} className="p-2 hover:text-primary disabled:opacity-30"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                    <span className="text-sm font-bold">{formatINR(l.sellingPrice * l.quantity)}</span>
                    <button aria-label={`Remove ${l.name}`} onClick={() => remove(l.productId, l.variantId)} className="rounded-full p-2 text-text-muted hover:bg-error-light hover:text-error"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
