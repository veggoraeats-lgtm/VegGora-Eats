"use client";

import { BarChart3, Boxes, ChefHat, Images, Layers, MessageSquare, Package, PlusCircle, ReceiptText, Star, Tags, Ticket, Undo2, Users, Wallet } from "lucide-react";
import PanelShell, { type NavItem } from "./PanelShell";

const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: BarChart3, exact: true },
  { href: "/admin/vendors", label: "Vendors", icon: ChefHat },
  { href: "/admin/products/new", label: "Add a dish", icon: PlusCircle, exact: true },
  { href: "/admin/products", label: "Products", icon: Boxes, exact: true },
  { href: "/admin/orders", label: "Orders", icon: Package },
  { href: "/admin/refunds", label: "Refunds", icon: Undo2 },
  { href: "/admin/payouts", label: "Payouts", icon: Wallet },
  { href: "/admin/categories", label: "Categories", icon: Layers },
  { href: "/admin/coupons", label: "Coupons", icon: Ticket },
  { href: "/admin/banners", label: "Banners", icon: Images },
  { href: "/admin/carousels", label: "Hero slides", icon: Images },
  { href: "/admin/collections", label: "Collections", icon: Tags },
  { href: "/admin/reviews", label: "Reviews", icon: Star },
  { href: "/admin/users", label: "Customers", icon: Users },
  { href: "/admin/messages", label: "Messages", icon: MessageSquare },
  { href: "/admin/finance", label: "Stock ledger", icon: ReceiptText },
];

export default function AdminShell({ children }: { children: React.ReactNode }) {
  return <PanelShell nav={NAV} title="Admin">{children}</PanelShell>;
}
