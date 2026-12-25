import Link from "next/link";
import { Store } from "lucide-react";
import { formatINR } from "@/src/lib/format";
import type { Checkout } from "@/src/lib/types";
import { SmartImage } from "@/src/components/ui/Visuals";

export function TotalsRows({ data }: { data: Pick<Checkout, "subtotal" | "discount" | "shippingFee" | "total"> }) {
  return (
    <dl className="space-y-2.5 text-sm">
      <div className="flex justify-between"><dt className="text-text-secondary">Subtotal</dt><dd className="font-semibold">{formatINR(data.subtotal)}</dd></div>
      {data.discount > 0 && <div className="flex justify-between text-success"><dt>Coupon discount</dt><dd className="font-semibold">− {formatINR(data.discount)}</dd></div>}
      <div className="flex justify-between"><dt className="text-text-secondary">Delivery</dt><dd className="font-semibold">{data.shippingFee ? formatINR(data.shippingFee) : "Free"}</dd></div>
      <div className="flex items-baseline justify-between border-t border-border pt-3.5 text-base"><dt className="font-bold">Total</dt><dd className="text-2xl font-bold">{formatINR(data.total)}</dd></div>
    </dl>
  );
}

/** Items grouped by seller, because each seller ships separately. */
export function Shipments({ data }: { data: Checkout }) {
  return (
    <div className="space-y-5">
      {data.shipments.map((s) => (
        <div key={s.vendor.id}>
          <p className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold text-text-secondary">
            <Store className="h-4 w-4" /><Link href={`/store/${s.vendor.slug}`} className="hover:text-primary">{s.vendor.storeName}</Link>
            <span className="ml-auto font-normal text-text-muted">{s.shippingFee ? `Delivery ${formatINR(s.shippingFee)}` : "Free delivery"}</span>
          </p>
          <ul className="space-y-3">
            {s.items.map((i) => (
              <li key={i.variantId} className="flex gap-3">
                <span className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-2"><SmartImage src={i.image} alt={i.name} className="h-full w-full object-cover" /><span className="absolute -right-0 -top-0 flex h-5 min-w-5 items-center justify-center rounded-bl-lg bg-foreground px-1 text-[10px] font-bold text-white">{i.quantity}</span></span>
                <div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold leading-snug">{i.name}</p><p className="text-xs text-text-muted">{i.variantLabel}</p></div>
                <p className="text-sm font-bold">{formatINR(i.lineTotal)}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
