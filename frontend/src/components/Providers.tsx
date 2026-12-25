"use client";

import { useEffect } from "react";
import { Toaster } from "sonner";
import { useAuthStore } from "@/src/store/authStore";
import { useWishlistStore } from "@/src/store/wishlistStore";

/** App-wide client setup: keeps the session fresh and syncs the wishlist for logged-in customers. */
export default function Providers({ children }: { children: React.ReactNode }) {
  const hydrated = useAuthStore((s) => s.hasHydrated);
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const loadWishlist = useWishlistStore((s) => s.load);
  const resetWishlist = useWishlistStore((s) => s.reset);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) { resetWishlist(); return; }
    refreshProfile().catch(() => {});
    if (role === "customer" || role === "vendor") loadWishlist().catch(() => {});
  }, [hydrated, token, role, refreshProfile, loadWishlist, resetWishlist]);

  return (
    <>
      {children}
      <Toaster position="top-center" toastOptions={{ style: { fontFamily: "var(--font-manrope)", borderRadius: "14px" } }} />
    </>
  );
}
