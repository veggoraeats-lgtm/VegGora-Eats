"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { bindAuth, get, post } from "@/src/lib/api";

export type UserRole = "customer" | "vendor" | "admin";
export type VendorStatus = import("@/src/lib/types").VendorStatus;

export interface AuthUser {
  _id: string; name: string; email: string; mobile?: string; role: UserRole;
  status: "active" | "blocked"; isEmailVerified?: boolean;
}
export interface AuthVendor { _id: string; storeName: string; slug: string; status: VendorStatus; statusReason?: string }
export interface Session { token: string; user: AuthUser; vendor: AuthVendor | null }

export interface VendorRegisterInput { email: string; otp: string; storeName: string; ownerName?: string; phone?: string }

interface AuthState {
  token: string | null; user: AuthUser | null; vendor: AuthVendor | null;
  isLoading: boolean; hasHydrated: boolean;
  login: (identifier: string, password: string) => Promise<Session>; // password login (admins)
  sendLoginOtp: (email: string) => Promise<{ isNewUser: boolean }>;
  verifyLoginOtp: (email: string, otp: string, name?: string) => Promise<Session>;
  register: (input: { name: string; email: string; mobile?: string; password: string }) => Promise<Session>;
  sendOtp: (email: string, purpose: "register" | "reset-password") => Promise<void>;
  registerVendor: (input: VendorRegisterInput) => Promise<Session>;
  resetPassword: (input: { email: string; otp: string; password: string }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => void;
  setHasHydrated: (v: boolean) => void;
}

/** Where each role lands after login. */
export const getHomePath = (user: Pick<AuthUser, "role">) =>
  user.role === "admin" ? "/admin" : user.role === "vendor" ? "/vendor" : "/";

export const useAuthStore = create<AuthState>()(
  persist(
    (set, getState) => {
      const withSession = async (request: () => Promise<Session>) => {
        set({ isLoading: true });
        try {
          const s = await request();
          set({ token: s.token, user: s.user, vendor: s.vendor ?? null });
          return s;
        } finally {
          set({ isLoading: false });
        }
      };
      return {
        token: null, user: null, vendor: null, isLoading: false, hasHydrated: false,
        login: (identifier, password) => withSession(() => post<Session>("/auth/login", { email: identifier.trim(), password })),
        sendLoginOtp: (email) => post<{ isNewUser: boolean }>("/auth/otp/send", { email }),
        verifyLoginOtp: (email, otp, name) => withSession(() => post<Session>("/auth/otp/verify", { email, otp, name: name || undefined })),
        register: (input) => withSession(() => post<Session>("/auth/register", input)),
        sendOtp: async (email, purpose) => { await post("/auth/send-otp", { email, purpose }); },
        registerVendor: (input) => withSession(() => post<Session>("/auth/vendor/register", input)),
        resetPassword: async (input) => { await post("/auth/reset-password", input); },
        refreshProfile: async () => {
          if (!getState().token) return;
          const me = await get<{ user: AuthUser; vendor: AuthVendor | null }>("/auth/me");
          set({ user: me.user, vendor: me.vendor });
        },
        logout: () => set({ token: null, user: null, vendor: null }),
        setHasHydrated: (v) => set({ hasHydrated: v }),
      };
    },
    {
      name: "veggora-auth",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ token: s.token, user: s.user, vendor: s.vendor }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    }
  )
);

bindAuth(() => useAuthStore.getState().token, () => useAuthStore.getState().logout());
