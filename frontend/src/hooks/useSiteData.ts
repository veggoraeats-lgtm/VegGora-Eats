"use client";

import { useEffect, useState } from "react";
import { catalog } from "@/src/lib/services";
import type { Category } from "@/src/lib/types";

type SiteConfig = Awaited<ReturnType<typeof catalog.config>>;

// Shared, module-level caches: the header, footer and cart all read the same data with one request.
let categoriesPromise: Promise<Category[]> | null = null;
let configPromise: Promise<SiteConfig> | null = null;

const fallbackConfig: SiteConfig = {
  currency: "INR", shippingFee: 0, freeShippingAbove: 0, codMaxAmount: 0, onlinePaymentsEnabled: true, paymentWindowMinutes: 30,
};

export function useCategories() {
  const [data, setData] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    categoriesPromise ??= catalog.categories().catch((e) => { categoriesPromise = null; throw e; });
    categoriesPromise.then(setData).catch(() => {}).finally(() => setLoading(false));
  }, []);
  return { categories: data, loading };
}

export function useSiteConfig() {
  const [data, setData] = useState<SiteConfig>(fallbackConfig);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    configPromise ??= catalog.config().catch((e) => { configPromise = null; throw e; });
    configPromise.then((c) => { setData(c); setReady(true); }).catch(() => {});
  }, []);
  return { config: data, ready };
}
