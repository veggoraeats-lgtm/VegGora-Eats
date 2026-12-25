"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { get } from "@/src/lib/api";
import type { PincodeInfo } from "@/src/lib/types";

interface LocationState {
  pincode: string | null; city: string | null; state: string | null; lat: number | null; lng: number | null;
  serviceable: boolean | null; restaurantCount: number;
  popupOpen: boolean; hasHydrated: boolean;
  check: (pincode: string) => Promise<PincodeInfo>; // look a pincode up without saving it
  choose: (info: PincodeInfo) => void; // remember the location
  openPopup: () => void; closePopup: () => void; clear: () => void;
  setHasHydrated: (v: boolean) => void;
}

export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      pincode: null, city: null, state: null, lat: null, lng: null, serviceable: null, restaurantCount: 0,
      popupOpen: false, hasHydrated: false,
      check: (pincode) => get<PincodeInfo>(`/location/pincode/${pincode}`),
      choose: (i) => set({ pincode: i.pincode, city: i.city, state: i.state, lat: i.lat, lng: i.lng, serviceable: i.serviceable, restaurantCount: i.restaurantCount, popupOpen: false }),
      openPopup: () => set({ popupOpen: true }),
      closePopup: () => set({ popupOpen: false }),
      clear: () => set({ pincode: null, city: null, state: null, lat: null, lng: null, serviceable: null, restaurantCount: 0 }),
      setHasHydrated: (v) => set({ hasHydrated: v }),
    }),
    {
      name: "veggora-location",
      partialize: (s) => ({ pincode: s.pincode, city: s.city, state: s.state, lat: s.lat, lng: s.lng, serviceable: s.serviceable, restaurantCount: s.restaurantCount }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    }
  )
);

/** The customer's pincode, read outside React (used by the API layer). */
export const currentPincode = () => useLocationStore.getState().pincode ?? undefined;
