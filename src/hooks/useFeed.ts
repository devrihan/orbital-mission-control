"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { fetchWithCache, type Fetched } from "@/lib/spaceApis";

export interface Feed<T> {
  data: T | null;
  loading: boolean;
  /** Showing last-good or fallback data. */
  stale: boolean;
  /** Failed with nothing to show. */
  failed: boolean;
  note?: string;
  fetchedAt: number | null;
  retry: () => void;
}

interface State<T> {
  key: string;
  result: Fetched<T> | null;
  failed: boolean;
}

/** Load a feed through the localStorage cache and keep polling it while the tab is visible. */
export function useFeed<T>(
  key: string,
  fetcher: () => Promise<Fetched<T>>,
  { ttlMinutes, pollSeconds }: { ttlMinutes: number; pollSeconds: number },
): Feed<T> {
  const [state, setState] = useState<State<T>>({ key: "", result: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const load = useEffectEvent(() => fetchWithCache(key, fetcher, ttlMinutes));

  useEffect(() => {
    let alive = true;
    const run = async () => {
      if (document.hidden) return;
      try {
        const result = await load();
        if (alive) setState({ key, result, failed: false });
      } catch {
        if (alive) setState({ key, result: null, failed: true });
      }
    };
    void run();
    const timer = setInterval(run, pollSeconds * 1000);
    document.addEventListener("visibilitychange", run);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [key, pollSeconds, attempt]);

  const retry = useCallback(() => {
    setState((s) => ({ ...s, failed: false }));
    setAttempt((n) => n + 1);
  }, []);

  const current = state.key === key ? state : null;
  return {
    data: current?.result?.data ?? null,
    loading: !current?.result && !current?.failed,
    stale: current?.result?.stale ?? false,
    failed: current?.failed ?? false,
    note: current?.result?.note,
    fetchedAt: current?.result?.fetchedAt ?? null,
    retry,
  };
}
