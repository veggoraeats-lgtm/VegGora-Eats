"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/src/lib/api";

interface Options { enabled?: boolean; refetchInterval?: number }

/**
 * Tiny data-fetching hook. `fetcher` is re-run whenever `deps` change.
 * Keeps the previous data on screen while the next request loads (no flicker).
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: unknown[], { enabled = true, refetchInterval }: Options = {}) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const fetchRef = useRef(fetcher);
  const runId = useRef(0);
  fetchRef.current = fetcher;

  const run = useCallback(async (silent = false) => {
    const id = ++runId.current;
    if (!silent) setLoading(true);
    try {
      const result = await fetchRef.current();
      if (id === runId.current) { setData(result); setError(null); }
    } catch (e) {
      if (id === runId.current) setError(errorMessage(e));
    } finally {
      if (id === runId.current) setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (enabled) void run(); else setLoading(false); }, [enabled, run, ...deps]);

  useEffect(() => {
    if (!refetchInterval || !enabled) return;
    const t = setInterval(() => void run(true), refetchInterval);
    return () => clearInterval(t);
  }, [refetchInterval, enabled, run]);

  return { data, error, loading, refetch: () => run(true), setData };
}
