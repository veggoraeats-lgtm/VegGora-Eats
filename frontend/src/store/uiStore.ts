"use client";

import { create } from "zustand";

interface UiState {
  cartOpen: boolean; menuOpen: boolean;
  setCartOpen: (v: boolean) => void; setMenuOpen: (v: boolean) => void;
}
export const useUiStore = create<UiState>((set) => ({
  cartOpen: false, menuOpen: false,
  setCartOpen: (cartOpen) => set({ cartOpen }),
  setMenuOpen: (menuOpen) => set({ menuOpen }),
}));
