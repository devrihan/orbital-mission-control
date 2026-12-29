"use client";

import { CloudSun, Compass, Ellipsis, Globe, Image as Picture, Moon, Newspaper, Orbit, Rocket, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { View } from "./MissionControl";

const ICONS: Record<View, LucideIcon> = {
  overview: Globe,
  solar: Orbit,
  tonight: Moon,
  launches: Rocket,
  weather: CloudSun,
  mars: Picture,
  explore: Compass,
  news: Newspaper,
};
const MAIN: View[] = ["overview", "solar", "news", "launches"];

/* The "look in More" hint shows until it is closed or More is opened, then never again on this device. */
const HINT_KEY = "omc:more-hint";
const hintListeners = new Set<() => void>();
let hintClosed = false;
const watchHint = (listener: () => void) => {
  hintListeners.add(listener);
  return () => void hintListeners.delete(listener);
};
const hintVisible = () => {
  try {
    return !hintClosed && localStorage.getItem(HINT_KEY) === null;
  } catch {
    return !hintClosed;
  }
};
const closeHint = () => {
  hintClosed = true;
  try {
    localStorage.setItem(HINT_KEY, "closed");
  } catch {
    // Storage blocked: it stays closed until the page is reloaded.
  }
  hintListeners.forEach((listener) => listener());
};

/** Phone and tablet navigation: everything within thumb reach, nothing to scroll. */
export default function TabBar({ views, view, onOpen }: {
  views: { id: View; label: string; intro: string }[];
  view: View;
  onOpen: (view: View) => void;
}) {
  const [more, setMore] = useState(false);
  const hint = useSyncExternalStore(watchHint, hintVisible, () => false);
  const root = useRef<HTMLElement>(null);
  const rest = views.filter((v) => !MAIN.includes(v.id));
  const inMore = rest.find((v) => v.id === view);

  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMore(false);
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setMore(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [more]);

  const toggleMore = () => {
    closeHint();
    setMore((v) => !v);
  };
  const open = (id: View) => {
    setMore(false);
    onOpen(id);
  };
  const tab = (active: boolean) =>
    `flex h-16 w-full flex-col items-center justify-center gap-1 text-xs ${active ? "font-normal text-white" : "text-neutral-400"}`;
  const bubble = (active: boolean) => `grid h-8 w-14 place-items-center rounded-full transition-colors ${active ? "bg-white text-black" : ""}`;

  return (
    <nav ref={root} aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-neutral-950 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {more && (
        <ul id="more-pages" className="absolute inset-x-3 bottom-full mb-3 overflow-hidden rounded-3xl border border-white/10 bg-neutral-900 p-2 shadow-2xl shadow-black">
          {rest.map((v) => {
            const Icon = ICONS[v.id];
            return (
              <li key={v.id}>
                <button type="button" aria-current={view === v.id ? "page" : undefined} onClick={() => open(v.id)} className={`flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left ${view === v.id ? "bg-white/10" : "active:bg-white/10"}`}>
                  <Icon size={22} className="shrink-0 text-white" aria-hidden />
                  <span>
                    <span className="block text-lg leading-tight text-white">{v.label}</span>
                    <span className="block text-sm leading-snug text-neutral-400">{v.intro}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {hint && !more && view === "overview" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-full mx-auto max-w-xl">
          <div className="hint-bob pointer-events-auto absolute bottom-3 right-3 flex w-64 items-start rounded-3xl bg-white text-black shadow-2xl shadow-black">
            <button type="button" onClick={toggleMore} className="flex-1 py-3 pl-4 text-left">
              <span className="block font-normal leading-snug">There&apos;s more to explore</span>
              <span className="block text-sm leading-snug text-neutral-700">Check out Mars studio, track tonight&apos;s sky and more</span>
            </button>
            <button type="button" aria-label="Close message" onClick={closeHint} className="grid size-11 shrink-0 place-items-center text-neutral-600"><X size={18} aria-hidden /></button>
            <span className="absolute -bottom-1.5 right-6 size-4 rotate-45 rounded-sm bg-white" aria-hidden />
          </div>
        </div>
      )}
      <ul className="mx-auto grid max-w-xl grid-cols-5 px-1">
        {MAIN.map((id) => {
          const Icon = ICONS[id];
          const active = view === id;
          return (
            <li key={id}>
              <button type="button" aria-current={active ? "page" : undefined} onClick={() => open(id)} className={tab(active)}>
                <span className={bubble(active)}><Icon size={20} aria-hidden /></span>
                {views.find((v) => v.id === id)?.label}
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" aria-expanded={more} aria-controls="more-pages" onClick={toggleMore} className={tab(Boolean(inMore) || more)}>
            <span className={bubble(Boolean(inMore))}><Ellipsis size={20} aria-hidden /></span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}
