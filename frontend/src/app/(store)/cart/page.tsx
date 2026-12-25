import type { Metadata } from "next";
import CartView from "@/src/components/checkout/CartView";

export const metadata: Metadata = { title: "Your cart" };

export default function CartPage() {
  return <CartView />;
}
