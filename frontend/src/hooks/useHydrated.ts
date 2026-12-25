"use client";

import { useSyncExternalStore } from "react";

/** true only in the browser, after hydration. Avoids server/client markup mismatches for persisted state. */
export const useHydrated = () =>
  useSyncExternalStore(() => () => {}, () => true, () => false);
