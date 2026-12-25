"use client";

import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/src/lib/api";
import { orders, type CartInput } from "@/src/lib/services";
import type { Checkout } from "@/src/lib/types";
import type { CartLine } from "@/src/store/cartStore";

/** Asks the server to price the cart (the server is the source of truth for prices, stock, coupons and shipping). */
export function useCheckoutPreview(lines: CartLine[], couponCode: string, enabled: boolean) {
  const [preview, setPreview] = useState<Checkout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const items: CartInput = useMemo(() => lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity })), [lines]);
  const key = JSON.stringify(items) + couponCode;

  useEffect(() => {
    if (!enabled || !items.length) { setPreview(null); setError(null); return; }
    let cancelled = false;
    setLoading(true);
    const run = async () => {
      try {
        const res = await orders.preview(items, couponCode);
        if (!cancelled) { setPreview(res); setError(null); setCouponError(null); }
      } catch (e) {
        const msg = errorMessage(e);
        if (cancelled) return;
        if (couponCode && /coupon/i.test(msg)) {
          setCouponError(msg);
          try { const plain = await orders.preview(items); if (!cancelled) { setPreview(plain); setError(null); } } catch (e2) { if (!cancelled) setError(errorMessage(e2)); }
        } else { setError(msg); setPreview(null); }
      } finally { if (!cancelled) setLoading(false); }
    };
    const t = setTimeout(run, 250);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return { preview, error, couponError, loading, items };
}
