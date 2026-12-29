"use client";

import { useSyncExternalStore } from "react";
import { nearestCity } from "@/lib/nearestCity";
import type { Place } from "@/lib/sky";

const KEY = "omc:place";
/** Used until, or unless, a detected position can be given a city name. */
export const UNNAMED = "your location";
const listeners = new Set<() => void>();
let place: Place | null = null;
let loaded = false;

function read(): Place | null {
  if (!loaded) {
    loaded = true;
    try {
      const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as Place | null;
      if (p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && p.timezone) {
        place = p;
        void nameIt(p);
      }
    } catch {
      /* unreadable: ask again */
    }
  }
  return place;
}

async function nameIt(p: Place) {
  if (p.name !== UNNAMED) return;
  const name = await nearestCity(p.latitude, p.longitude).catch(() => null);
  // Skip if another place was chosen meanwhile.
  if (name && place === p) setPlace({ ...p, name });
}

/** Saved in this browser only. */
export function setPlace(next: Place | null) {
  place = next;
  loaded = true;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* kept for this visit */
  }
  listeners.forEach((l) => l());
  if (next) void nameIt(next);
}

export const usePlace = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => null,
  );
