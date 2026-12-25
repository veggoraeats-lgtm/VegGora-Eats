"use client";

import { catalog } from "@/src/lib/services";
import ProductListing from "./ProductListing";

export default function ShopView() {
  return <ProductListing title="All products" fetcher={(q) => catalog.products(q)} />;
}
