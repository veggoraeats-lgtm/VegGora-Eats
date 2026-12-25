"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ExternalLink, LogOut, Menu, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { useAuthStore } from "@/src/store/authStore";
import Logo from "@/src/components/ui/Logo";
import { NotificationBell } from "@/src/components/layout/AccountMenu";

export interface NavItem { href: string; label: string; icon: LucideIcon; exact?: boolean; badge?: string | number }

export default function PanelShell({ nav, title, children, banner }: { nav: NavItem[]; title: string; children: React.ReactNode; banner?: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [open, setOpen] = useState(false);

  const active = (n: NavItem) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(`${n.href}/`));
  const Sidebar = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-text">
      <div className="flex items-center justify-between px-5 py-5"><Logo light /><button className="rounded-full p-2 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button></div>
      <p className="px-6 pb-2 text-[11px] font-bold tracking-wider text-sidebar-text/60">{title.toUpperCase()}</p>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label={title}>
        {nav.map((n) => (
          <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active(n) ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition", active(n) ? "bg-accent text-accent-ink" : "hover:bg-white/10 hover:text-white")}>
            <n.icon className="h-[18px] w-[18px]" />{n.label}
            {n.badge != null && <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold", active(n) ? "bg-accent-ink/15" : "bg-berry text-white")}>{n.badge}</span>}
          </Link>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <Link href="/" className="mb-3 flex items-center gap-2 text-xs font-semibold hover:text-white"><ExternalLink className="h-3.5 w-3.5" />View storefront</Link>
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-bold text-white">{user?.name.charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{user?.name}</p><p className="truncate text-xs">{user?.email}</p></div>
          <button onClick={() => { logout(); router.replace("/"); }} aria-label="Sign out" className="rounded-full p-2 hover:bg-white/10"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{Sidebar}</aside>
      {open && <div className="fixed inset-0 z-[150] lg:hidden"><div className="anim-fade absolute inset-0 bg-[#0b1710]/60" onClick={() => setOpen(false)} /><div className="anim-drawer-left absolute inset-y-0 left-0 w-72">{Sidebar}</div></div>}
      <div className="min-w-0">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-xl sm:px-8">
          <button className="rounded-full p-2 hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-6 w-6" /></button>
          <p className="font-display text-lg font-semibold lg:hidden">{title}</p>
          <div className="ml-auto"><NotificationBell /></div>
        </header>
        {banner}
        <main className="px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
