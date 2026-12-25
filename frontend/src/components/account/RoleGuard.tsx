"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getHomePath, useAuthStore, type UserRole } from "@/src/store/authStore";
import { Spinner } from "@/src/components/ui/Feedback";

/**
 * Keeps the wrong people out of a section of the UI. This is for a smooth experience only;
 * real protection is the backend, which answers 401/403 to anything a user is not allowed to do.
 */
export default function RoleGuard({ allow, loginPath = "/login", children }: { allow?: UserRole[]; loginPath?: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useAuthStore((s) => s.hasHydrated);
  const user = useAuthStore((s) => s.user);
  const allowed = !!user && (!allow || allow.includes(user.role));

  useEffect(() => {
    if (!hydrated) return;
    if (!user) router.replace(`${loginPath}?next=${encodeURIComponent(pathname)}`);
    else if (!allowed) router.replace(getHomePath(user));
  }, [hydrated, user, allowed, loginPath, pathname, router]);

  if (!hydrated || !allowed) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner className="h-7 w-7" /></div>;
  return <>{children}</>;
}
