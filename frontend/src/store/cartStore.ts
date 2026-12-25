"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product, Variant } from "@/src/lib/types";

/** What we remember about a cart line. Prices shown here are a snapshot; the server re-prices at checkout. */
export interface CartLine {
  productId: string; variantId: string; quantity: number;
  name: string; slug: string; image: string; variantLabel: string;
  price: number; sellingPrice: number; stock: number; vendorName?: string;
}

interface CartState {
  items: CartLine[];
  couponCode: string;
  setCoupon: (code: string) => void;
  add: (product: Product, variant: Variant, quantity?: number) => { ok: boolean; message?: string };
  setQuantity: (productId: string, variantId: string, quantity: number) => void;
  remove: (productId: string, variantId: string) => void;
  clear: () => void;
}

const same = (a: CartLine, productId: string, variantId: string) => a.productId === productId && a.variantId === variantId;

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      couponCode: "",
      setCoupon: (couponCode) => set({ couponCode }),
      add: (product, variant, quantity = 1) => {
        if (variant.stock <= 0) return { ok: false, message: "This variant is out of stock." };
        const existing = get().items.find((i) => same(i, product._id, variant._id));
        const nextQty = Math.min((existing?.quantity ?? 0) + quantity, variant.stock);
        const line: CartLine = {
          productId: product._id, variantId: variant._id, quantity: nextQty, name: product.name, slug: product.slug,
          image: (!variant.useProductImages && variant.images?.[0]?.url) || product.images?.[0]?.url || "",
          variantLabel: variant.label, price: variant.price, sellingPrice: variant.sellingPrice, stock: variant.stock,
          vendorName: product.vendor?.storeName,
        };
        set((s) => ({ items: existing ? s.items.map((i) => (same(i, product._id, variant._id) ? line : i)) : [...s.items, line] }));
        return existing && existing.quantity + quantity > variant.stock
          ? { ok: true, message: `Only ${variant.stock} available. Cart updated to the maximum.` }
          : { ok: true };
      },
      setQuantity: (productId, variantId, quantity) =>
        set((s) => ({
          items: s.items.map((i) => (same(i, productId, variantId) ? { ...i, quantity: Math.min(Math.max(1, quantity), i.stock) } : i)),
        })),
      remove: (productId, variantId) => set((s) => ({ items: s.items.filter((i) => !same(i, productId, variantId)) })),
      clear: () => set({ items: [], couponCode: "" }),
    }),
    { name: "veggora-cart" }
  )
);

export const selectCartCount = (s: CartState) => s.items.reduce((n, i) => n + i.quantity, 0);
export const selectCartSubtotal = (s: CartState) => s.items.reduce((n, i) => n + i.sellingPrice * i.quantity, 0);
