"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { Feed } from "@/hooks/useFeed";

type Signal = Pick<Feed<unknown>, "stale" | "failed" | "note" | "retry">;

/** Renders nothing while the feed is healthy. */
export function SignalPill({ feed, compact = false }: { feed: Signal; compact?: boolean }) {
  if (!feed.stale && !feed.failed) return null;
  const text = feed.failed ? "SIGNAL LOST - NO DATA" : "SIGNAL DEGRADED - CACHED DATA";
  return (
    <span
      role="status"
      title={feed.note ?? text}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-hazard/15 px-2.5 py-1 text-[0.68rem] font-normal text-hazard"
    >
      <TriangleAlert size={11} aria-hidden />
      {compact ? <span className="sr-only">{text}</span> : `[${text}]`}
      {feed.failed && (
        <button type="button" onClick={feed.retry} aria-label="Retry" className="hover:text-white">
          <RefreshCw size={11} />
        </button>
      )}
    </span>
  );
}

export function CardTitle({ icon, title, feed, action }: {
  icon: ReactNode;
  title: string;
  feed?: Signal;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-center gap-2.5 text-white">
      <span aria-hidden>{icon}</span>
      <h2 className="text-lg font-light">{title}</h2>
      {feed && <SignalPill feed={feed} compact />}
      {action && <span className="ml-auto">{action}</span>}
    </header>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex w-fit flex-wrap gap-0.5 rounded-3xl border border-white/8 bg-white/5 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3 py-1 text-sm transition-colors ${
            o.value === value ? "bg-white font-normal text-black" : "text-neutral-300 hover:text-white"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Digits in fixed-width slots, so a ticking value never shifts sideways. */
export function Ticking({ children }: { children: string }) {
  return (
    <span aria-label={children} role="text" className="whitespace-nowrap">
      {[...children].map((c, i) => (
        <span key={i} aria-hidden className={/\d/.test(c) ? "inline-block w-[0.6em] text-center" : ""}>
          {c}
        </span>
      ))}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="p-6 text-center text-sm text-neutral-400">{children}</p>;
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 py-3" aria-label="Loading" role="status">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/5" />
      ))}
    </div>
  );
}
