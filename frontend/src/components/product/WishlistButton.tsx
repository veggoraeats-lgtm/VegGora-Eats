"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { errorMessage } from "@/src/lib/api";
import { useHydrated } from "@/src/hooks/useHydrated";
import { useAuthStore } from "@/src/store/authStore";
import { useWishlistStore } from "@/src/store/wishlistStore";

export default function WishlistButton({ productId, className, withLabel }: { productId: string; className?: string; withLabel?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const token = useAuthStore((s) => s.token);
  const saved = useWishlistStore((s) => s.ids.includes(productId));
  const toggle = useWishlistStore((s) => s.toggle);
  const [busy, setBusy] = useState(false);
  const on = hydrated && saved;

  const click = async (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!token) { toast.info("Sign in to save products to your wishlist."); router.push(`/login?next=${encodeURIComponent(pathname)}`); return; }
    setBusy(true);
    try { toast.success((await toggle(productId)) ? "Saved to wishlist" : "Removed from wishlist"); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <button onClick={click} disabled={busy} aria-pressed={on} aria-label={on ? "Remove from wishlist" : "Add to wishlist"}
      className={cn("flex items-center justify-center gap-2 rounded-full transition active:scale-90", withLabel ? "h-11 border border-border-strong bg-surface px-5 text-sm font-semibold hover:border-berry" : "h-9 w-9 bg-white/90 shadow-sm backdrop-blur hover:bg-white", className)}>
      <Heart className={cn("h-[18px] w-[18px] transition", on ? "fill-berry text-berry" : "text-foreground")} />
      {withLabel && (on ? "Saved" : "Save")}
    </button>
  );
}
