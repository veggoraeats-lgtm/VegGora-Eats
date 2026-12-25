"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, Heart, LayoutDashboard, LogOut, MapPin, Package, Shield, Store, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { timeAgo } from "@/src/lib/format";
import { account } from "@/src/lib/services";
import { useQuery } from "@/src/hooks/useQuery";
import { useClickOutside } from "@/src/hooks/useClickOutside";
import { useHydrated } from "@/src/hooks/useHydrated";
import { useAuthStore } from "@/src/store/authStore";
import { buttonClass } from "@/src/components/ui/Button";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);
  const { data, refetch } = useQuery(() => account.notifications(1), [], { refetchInterval: 60000 });
  const unread = data?.unreadCount ?? 0;

  const readAll = async () => { await account.markAllRead().catch(() => {}); refetch(); };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative rounded-full p-2.5 text-foreground transition hover:bg-surface-2">
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-berry px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="anim-pop absolute right-0 top-[calc(100%+8px)] z-50 w-[340px] overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="font-semibold">Notifications</p>
            {unread > 0 && <button onClick={readAll} className="text-xs font-semibold text-primary">Mark all read</button>}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {!data?.data.length ? <p className="px-4 py-8 text-center text-sm text-text-secondary">You are all caught up.</p> :
              data.data.slice(0, 8).map((n) => (
                <Link key={n._id} href={n.link || "/account/notifications"} onClick={() => { setOpen(false); account.markRead(n._id).then(refetch).catch(() => {}); }}
                  className={cn("block border-b border-border/60 px-4 py-3 text-sm hover:bg-surface-2", !n.isRead && "bg-primary-light/40")}>
                  <p className="font-semibold">{n.title}</p>
                  <p className="line-clamp-2 text-text-secondary">{n.message}</p>
                  <p className="mt-0.5 text-xs text-text-muted">{timeAgo(n.createdAt)}</p>
                </Link>
              ))}
          </div>
          <Link href="/account/notifications" onClick={() => setOpen(false)} className="block px-4 py-3 text-center text-sm font-semibold text-primary hover:bg-surface-2">View all</Link>
        </div>
      )}
    </div>
  );
}

export default function AccountMenu() {
  const router = useRouter();
  const hydrated = useHydrated();
  const user = useAuthStore((s) => s.user);
  const vendor = useAuthStore((s) => s.vendor);
  const logout = useAuthStore((s) => s.logout);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);

  if (!hydrated) return <div className="h-10 w-24" />;
  if (!user) {
    return (
      <div className="flex items-center gap-1.5">
        <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-semibold hover:bg-surface-2 sm:block">Sign in</Link>
        <Link href="/register" className={buttonClass("primary", "sm")}>Join</Link>
      </div>
    );
  }

  const item = "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-surface-2";
  const close = () => setOpen(false);
  return (
    <div className="flex items-center gap-1">
      <NotificationBell />
      <div ref={ref} className="relative">
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-surface-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{user.name.charAt(0).toUpperCase()}</span>
          <ChevronDown className={cn("hidden h-4 w-4 transition sm:block", open && "rotate-180")} />
        </button>
        {open && (
          <div className="anim-pop absolute right-0 top-[calc(100%+8px)] z-50 w-72 rounded-2xl border border-border bg-surface p-2 shadow-[var(--shadow-pop)]">
            <div className="px-3 py-2.5">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-xs text-text-muted">{user.email}</p>
              <p className="mt-1.5 inline-block rounded-full bg-primary-light px-2 py-0.5 text-[11px] font-bold capitalize text-primary">{user.role}</p>
            </div>
            <div className="my-1 border-t border-border" />
            {user.role === "admin" && <Link href="/admin" onClick={close} className={item}><Shield className="h-4 w-4 text-primary" />Admin panel</Link>}
            {user.role === "vendor" && (
              <Link href="/vendor" onClick={close} className={item}>
                <Store className="h-4 w-4 text-primary" />Vendor dashboard
                {vendor && vendor.status !== "approved" && <span className="ml-auto rounded-full bg-warning-light px-2 py-0.5 text-[10px] font-bold capitalize text-warning">{vendor.status}</span>}
              </Link>
            )}
            <Link href="/account" onClick={close} className={item}><UserIcon className="h-4 w-4 text-text-muted" />My profile</Link>
            <Link href="/account/orders" onClick={close} className={item}><Package className="h-4 w-4 text-text-muted" />My orders</Link>
            <Link href="/wishlist" onClick={close} className={item}><Heart className="h-4 w-4 text-text-muted" />Wishlist</Link>
            <Link href="/account/addresses" onClick={close} className={item}><MapPin className="h-4 w-4 text-text-muted" />Addresses</Link>
            {user.role !== "customer" && <Link href={user.role === "admin" ? "/admin" : "/vendor"} onClick={close} className={cn(item, "sm:hidden")}><LayoutDashboard className="h-4 w-4 text-text-muted" />Dashboard</Link>}
            <div className="my-1 border-t border-border" />
            <button onClick={() => { logout(); close(); toast.success("Signed out"); router.push("/"); }} className={cn(item, "w-full text-error")}><LogOut className="h-4 w-4" />Sign out</button>
          </div>
        )}
      </div>
    </div>
  );
}
