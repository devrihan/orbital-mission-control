"use client";

import { useSyncExternalStore } from "react";

let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function tick() {
  now = Date.now();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(tick, 1000);
    tick();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** The current hour, for work too heavy to redo every second. */
export function useHour(): number {
  return useSyncExternalStore(subscribe, () => Math.floor(now / 3_600_000) * 3_600_000, () => 0);
}

/** Shared 1 Hz clock. Returns 0 during SSR/hydration so markup always matches. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, () => now, () => 0);
}
