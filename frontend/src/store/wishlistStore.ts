"use client";

import { create } from "zustand";
import { del, get, post } from "@/src/lib/api";
import type { Product } from "@/src/lib/types";

interface WishlistState {
  ids: string[]; products: Product[]; loaded: boolean;
  load: () => Promise<void>;
  toggle: (productId: string) => Promise<boolean>; // resolves to the new state (true = saved)
  reset: () => void;
}

/** Wishlist lives on the server for logged-in customers. */
export const useWishlistStore = create<WishlistState>()((set, getState) => ({
  ids: [], products: [], loaded: false,
  load: async () => {
    const products = await get<Product[]>("/wishlist");
    set({ products, ids: products.map((p) => p._id), loaded: true });
  },
  toggle: async (productId) => {
    const saved = getState().ids.includes(productId);
    set((s) => ({ ids: saved ? s.ids.filter((i) => i !== productId) : [...s.ids, productId] })); // optimistic
    try {
      if (saved) await del(`/wishlist/${productId}`);
      else await post(`/wishlist/${productId}`);
      set((s) => ({ products: saved ? s.products.filter((p) => p._id !== productId) : s.products }));
      return !saved;
    } catch (e) {
      set((s) => ({ ids: saved ? [...s.ids, productId] : s.ids.filter((i) => i !== productId) })); // roll back
      throw e;
    }
  },
  reset: () => set({ ids: [], products: [], loaded: false }),
}));
