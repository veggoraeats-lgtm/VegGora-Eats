"use client";

import Link from "next/link";
import { BarChart3, ClipboardList, Package, Star, UtensilsCrossed, Wallet, Warehouse } from "lucide-react";
import { useAuthStore } from "@/src/store/authStore";
import { humanize } from "@/src/lib/format";
import PanelShell, { type NavItem } from "./PanelShell";

const NAV: NavItem[] = [
  { href: "/vendor", label: "Dashboard", icon: BarChart3, exact: true },
  { href: "/vendor/application", label: "Application", icon: ClipboardList },
  { href: "/vendor/products", label: "Menu & products", icon: UtensilsCrossed },
  { href: "/vendor/inventory", label: "Inventory", icon: Warehouse },
  { href: "/vendor/orders", label: "Orders", icon: Package },
  { href: "/vendor/reviews", label: "Reviews", icon: Star },
  { href: "/vendor/payouts", label: "Payouts", icon: Wallet },
];

export default function VendorShell({ children }: { children: React.ReactNode }) {
  const vendor = useAuthStore((s) => s.vendor);
  const live = vendor?.status === "approved";
  const banner = vendor && !live ? (
    <div className="border-b border-warning/30 bg-warning-light px-4 py-3 text-sm sm:px-8">
      <b className="text-warning">Your application is {humanize(vendor.status).toLowerCase()}.</b>{" "}
      <span className="text-text-secondary">{vendor.status === "draft" ? "Complete and submit it to start selling." : vendor.status === "more_info" ? "We need a few more details from you." : "You can add products once you are approved."}</span>{" "}
      <Link href="/vendor/application" className="font-bold text-primary underline underline-offset-2">Open application</Link>
    </div>
  ) : null;
  return <PanelShell nav={NAV} title="Vendor" banner={banner}>{children}</PanelShell>;
}
