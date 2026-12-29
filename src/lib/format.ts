import type { Launch } from "./spaceApis";

const pad = (n: number) => String(n).padStart(2, "0");
const intl = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const int = (n: number) => intl.format(n);

export function countdown(net: string, now: number): string {
  const diff = Date.parse(net) - now;
  const s = Math.floor(Math.abs(diff) / 1000);
  return `T${diff >= 0 ? "-" : "+"} ${pad(Math.floor(s / 86400))}:${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

/** Ticking countdown, or "NET <date>" when only the day or month is known. */
export function launchClock(l: Launch, now: number): string {
  if (!now) return "T- --:--:--:--";
  if (/^(second|minute|hour)/i.test(l.precision)) return countdown(l.net, now);
  const quarter = l.precision.match(/^quarter (\d)/i);
  if (quarter) return `NET Q${quarter[1]} ${l.net.slice(0, 4)}`;
  const day = /day/i.test(l.precision);
  return `NET ${new Date(l.net).toLocaleDateString("en-GB", {
    day: day ? "numeric" : undefined,
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })}`;
}

export function ago(time: number, now: number): string {
  const m = Math.max(0, Math.floor((now - time) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  return `${Math.floor(m / 1440)}d ago`;
}

export const utcStamp = (t: number | string) =>
  `${new Date(t).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export const lat = (v: number, d = 2) => `${Math.abs(v).toFixed(d)}°${v >= 0 ? "N" : "S"}`;
export const lng = (v: number, d = 2) => `${Math.abs(v).toFixed(d)}°${v >= 0 ? "E" : "W"}`;

/* ---------------------------------------------------------------- launches */

const FLOWN = new Set(["Success", "Failure", "Partial Failure", "In Flight", "Deployed"]);

/** Upcoming launches only: the API keeps finished ones in its list for about a day. */
export const pending = (launches: Launch[], now: number) =>
  launches
    .filter((l) => !FLOWN.has(l.statusAbbrev) && Date.parse(l.net) > now - 15 * 60_000)
    .sort((a, b) => Date.parse(a.net) - Date.parse(b.net));

const HIGHLIGHT: [RegExp, string, string][] = [
  [/indian space research|\bISRO\b/i, "ISRO", "bg-ember/20 text-orange-200"],
  [/spacex/i, "SpaceX", "bg-white/15 text-white"],
  [/national aeronautics|\bNASA\b/i, "NASA", "bg-alert/20 text-red-200"],
  [/european space agency|\bESA\b/i, "ESA", "bg-signal/20 text-green-200"],
];

export function agencyBadge(l: Launch): { label: string; className: string } {
  for (const name of l.agencies) {
    const hit = HIGHLIGHT.find(([re]) => re.test(name));
    if (hit) return { label: hit[1], className: hit[2] };
  }
  return { label: l.provider, className: "bg-white/8 text-neutral-300" };
}

/* ----------------------------------------------------------- geomagnetism */

export interface KpLevel {
  color: string;
  label: string;
  scale: string;
}
export function kpLevel(kp: number): KpLevel {
  // NOAA G-scale: Kp 5 = G1 ... Kp 9 = G5. Feed values are thirds (4.67 = 5-).
  const g = Math.min(5, Math.floor(kp + 0.34) - 4);
  if (g >= 1) {
    const name = ["Minor", "Moderate", "Strong", "Severe", "Extreme"][g - 1];
    return { color: g >= 2 ? "#FF4D5E" : "#FF7A3D", label: `${name} storm`, scale: `G${g}` };
  }
  if (kp >= 3.67) return { color: "#FF7A3D", label: "Active", scale: "G0" };
  if (kp >= 2.67) return { color: "#86EF6B", label: "Unsettled", scale: "G0" };
  return { color: "#86EF6B", label: "Quiet", scale: "G0" };
}
