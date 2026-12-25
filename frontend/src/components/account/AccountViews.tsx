"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Heart, MapPin, Package, Plus, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { errorMessage } from "@/src/lib/api";
import { formatDate, formatINR, timeAgo } from "@/src/lib/format";
import { account, orders as ordersApi } from "@/src/lib/services";
import type { Address } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import { useAuthStore } from "@/src/store/authStore";
import { useLocationStore } from "@/src/store/locationStore";
import { useWishlistStore } from "@/src/store/wishlistStore";
import Button from "@/src/components/ui/Button";
import { ConfirmDialog, EmptyState, PageLoader, Skeleton } from "@/src/components/ui/Feedback";
import { Field, Input } from "@/src/components/ui/Field";
import Pagination from "@/src/components/ui/Pagination";
import { SmartImage } from "@/src/components/ui/Visuals";
import ProductCard from "@/src/components/product/ProductCard";
import { OrderStatusBadge } from "@/src/components/orders/OrderParts";
import RoleGuard from "./RoleGuard";
import AddressForm from "./AddressForm";

const NAV = [["/account", "Profile", User], ["/account/orders", "My orders", Package], ["/account/addresses", "Addresses", MapPin], ["/wishlist", "Wishlist", Heart], ["/account/notifications", "Notifications", Bell]] as const;

export function AccountLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <RoleGuard>
      <div className="container-x py-8 sm:py-12">
        <h1 className="mb-8 text-4xl font-semibold sm:text-5xl">My account</h1>
        <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
          <nav aria-label="Account" className="no-scrollbar flex gap-2 overflow-x-auto lg:flex-col lg:gap-1">
            {NAV.map(([href, label, Icon]) => (
              <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={cn("flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition", pathname === href || (href !== "/account" && pathname.startsWith(href)) ? "bg-primary text-white" : "bg-surface-2 hover:bg-surface-3 lg:bg-transparent")}><Icon className="h-[18px] w-[18px]" />{label}</Link>
            ))}
          </nav>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </RoleGuard>
  );
}

export function ProfileView() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { refreshProfile, logout } = useAuthStore.getState();
  const [name, setName] = useState(user?.name ?? "");
  const [mobile, setMobile] = useState(user?.mobile ?? "");
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mobile && !/^\d{10}$/.test(mobile)) return toast.error("Mobile number must be 10 digits.");
    setBusy(true);
    try { await account.updateProfile({ name: name.trim(), mobile: mobile || undefined }); await refreshProfile(); toast.success("Profile updated"); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="max-w-xl space-y-5 rounded-[var(--radius-lg)] border border-border bg-surface p-6 sm:p-8">
      <h2 className="text-2xl font-semibold">Your details</h2>
      <Field label="Email" hint="You sign in with a code sent to this address."><Input value={user.email} disabled /></Field>
      <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></Field>
      <Field label="Mobile number"><Input value={mobile} inputMode="tel" onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit number" /></Field>
      <div className="flex gap-3"><Button type="submit" loading={busy}>Save changes</Button><Button type="button" variant="ghost" onClick={() => { logout(); router.replace("/"); }}>Sign out</Button></div>
    </form>
  );
}

export function CustomerOrders() {
  const [page, setPage] = useState(1);
  const { data, loading } = useQuery(() => ordersApi.list({ page, limit: 8 }), [page]);
  if (loading && !data) return <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>;
  if (!data?.items.length) return <EmptyState icon={<Package className="h-7 w-7" />} title="No orders yet" text="When you order, it will show up here with live tracking." action={<Button href="/restaurants">Find something to eat</Button>} />;
  return (
    <>
      <ul className="space-y-4">{data.items.map((o) => (
        <li key={o._id}><Link href={`/account/orders/${o._id}`} className="block rounded-[var(--radius-lg)] border border-border bg-surface p-5 transition hover:border-primary hover:shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">{o.orderNumber}</p><p className="text-sm text-text-muted">{typeof o.vendor === "string" ? "" : o.vendor.storeName} · {formatDate(o.createdAt)}</p></div><OrderStatusBadge status={o.orderStatus} /></div>
          <div className="mt-4 flex items-center gap-2">{o.items.slice(0, 5).map((i) => <span key={i._id} className="h-14 w-12 overflow-hidden rounded-lg bg-surface-2"><SmartImage src={i.image} alt={i.name} className="h-full w-full object-cover" /></span>)}<span className="ml-auto text-lg font-bold">{formatINR(o.totalAmount)}</span></div>
        </Link></li>))}</ul>
      <Pagination className="mt-8" pagination={data.pagination} onChange={setPage} />
    </>
  );
}

export function AddressesView() {
  const user = useAuthStore((s) => s.user);
  const loc = useLocationStore();
  const { data, loading, refetch } = useQuery(() => account.addresses(), []);
  const [editing, setEditing] = useState<Address | null | "new">(null);
  const [del, setDel] = useState<Address | null>(null);
  if (loading && !data) return <PageLoader />;
  return (
    <>
      <div className="mb-5 flex items-center justify-between"><h2 className="text-2xl font-semibold">Saved addresses</h2><Button size="sm" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />Add address</Button></div>
      {!data?.length ? <EmptyState icon={<MapPin className="h-7 w-7" />} title="No saved addresses" text="Add one to check out faster." /> : (
        <div className="grid gap-4 sm:grid-cols-2">{data.map((a) => (
          <div key={a._id} className="rounded-[var(--radius-lg)] border border-border bg-surface p-5 text-sm">
            <p className="flex items-center gap-2 font-bold">{a.name}<span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] capitalize">{a.type}</span>{a.isDefault && <span className="rounded-full bg-primary-light px-2 py-0.5 text-[10px] text-primary">Default</span>}</p>
            <p className="mt-2 text-text-secondary">{a.addressLine}{a.landmark ? `, ${a.landmark}` : ""}, {a.city}, {a.state} {a.pincode}</p><p className="text-text-muted">Phone {a.mobile}</p>
            <div className="mt-4 flex gap-1"><Button size="sm" variant="secondary" onClick={() => setEditing(a)}>Edit</Button>{!a.isDefault && <Button size="sm" variant="ghost" onClick={() => account.setDefaultAddress(a._id).then(refetch)}>Make default</Button>}<button aria-label="Delete address" onClick={() => setDel(a)} className="ml-auto rounded-full p-2 text-error hover:bg-error-light"><Trash2 className="h-4 w-4" /></button></div>
          </div>))}</div>)}
      {editing && <AddressForm open onClose={() => setEditing(null)} address={editing === "new" ? null : editing} onSaved={() => refetch()} defaults={{ name: user?.name ?? "", mobile: user?.mobile ?? "", city: loc.city ?? "", state: loc.state ?? "", pincode: loc.pincode ?? "", isDefault: !data?.length }} />}
      <ConfirmDialog open={!!del} danger title="Delete address?" message="This address will be removed from your account." confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { if (del) { await account.deleteAddress(del._id).catch((e) => toast.error(errorMessage(e))); setDel(null); refetch(); } }} />
    </>
  );
}

export function NotificationsView() {
  const [page, setPage] = useState(1);
  const { data, loading, refetch } = useQuery(() => account.notifications(page), [page]);
  if (loading && !data) return <PageLoader />;
  return (
    <>
      <div className="mb-5 flex items-center justify-between"><h2 className="text-2xl font-semibold">Notifications</h2>{!!data?.unreadCount && <Button size="sm" variant="outline" onClick={() => account.markAllRead().then(refetch)}>Mark all as read</Button>}</div>
      {!data?.data.length ? <EmptyState icon={<Bell className="h-7 w-7" />} title="You are all caught up" /> : (
        <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">{data.data.map((n) => (
          <li key={n._id}><Link href={n.link || "#"} onClick={() => !n.isRead && account.markRead(n._id).then(refetch)} className={cn("block px-5 py-4 hover:bg-surface-2", !n.isRead && "bg-primary-light/40")}><p className="font-bold">{n.title}</p><p className="text-sm text-text-secondary">{n.message}</p><p className="mt-1 text-xs text-text-muted">{timeAgo(n.createdAt)}</p></Link></li>))}</ul>)}
      <Pagination className="mt-8" pagination={data?.pagination} onChange={setPage} />
    </>
  );
}

export function WishlistView() {
  const products = useWishlistStore((s) => s.products);
  const loaded = useWishlistStore((s) => s.loaded);
  return (
    <RoleGuard>
      <div className="container-x py-8 sm:py-12">
        <h1 className="text-4xl font-semibold sm:text-5xl">Your wishlist</h1>
        {!loaded ? <PageLoader /> : !products.length ? <EmptyState icon={<Heart className="h-7 w-7" />} title="Nothing saved yet" text="Tap the heart on any dish to save it here." action={<Button href="/shop">Browse dishes</Button>} /> : (
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 xl:grid-cols-4">{products.map((p) => <ProductCard key={p._id} product={p} />)}</div>)}
      </div>
    </RoleGuard>
  );
}
