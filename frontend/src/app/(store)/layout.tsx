import { Suspense } from "react";
import Header from "@/src/components/layout/Header";
import Footer from "@/src/components/layout/Footer";
import CartDrawer from "@/src/components/layout/CartDrawer";
import AppChrome from "@/src/components/layout/AppChrome";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[300] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <Suspense fallback={<div className="h-[124px] border-b border-border bg-background" />}><Header /></Suspense>
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer />
      <CartDrawer />
      <AppChrome />
    </>
  );
}
