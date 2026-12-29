import { cached, respond, upstream } from "@/lib/server/upstream";
import type { SatelliteSet, SatelliteTle, SatGroup } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

const SOURCES: { group: SatGroup; query: string; take: number }[] = [
  { group: "Starlink", query: "starlink", take: 110 },
  { group: "GPS", query: "gps-ops", take: 30 },
  { group: "Earth observation", query: "resource", take: 40 },
  { group: "Notable", query: "visual", take: 20 },
];

function parseTle(text: string, group: SatGroup): SatelliteTle[] {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd());
  const out: SatelliteTle[] = [];
  for (let i = 0; i + 2 < lines.length; i++) {
    if (lines[i + 1].startsWith("1 ") && lines[i + 2].startsWith("2 ")) {
      out.push({ name: lines[i].trim(), group, line1: lines[i + 1], line2: lines[i + 2] });
      i += 2;
    }
  }
  return out;
}

/** Even sampling: the first N Starlinks share a few planes and would bunch up. */
function sample<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  return Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)]);
}

const ISS = "25544";
const catalogId = (s: SatelliteTle) => s.line1.slice(2, 7);

/**
 * One cache entry per CelesTrak file. CelesTrak answers 403 (and eventually blocks
 * the IP) if a file is downloaded more than once per 2 h update, so a failed file
 * is left alone for the full 2 h and never causes the others to be re-downloaded.
 */
function loadGroup({ group, query, take }: (typeof SOURCES)[number]) {
  return cached<SatelliteTle[]>(
    `tle-${query}`,
    120,
    async () => {
      const res = await upstream(
        `https://celestrak.org/NORAD/elements/gp.php?GROUP=${query}&FORMAT=tle`,
        30_000,
      );
      const all = parseTle(await res.text(), group);
      if (!all.length) throw new Error(`CelesTrak ${query} returned no elements`);
      // Spent rocket bodies and debris are not active satellites.
      const active = all.filter((s) => catalogId(s) !== ISS && !/R\/B|\bDEB\b/.test(s.name));
      // Keep spares, because a satellite can appear in two groups.
      return { data: [...all.filter((s) => catalogId(s) === ISS), ...sample(active, take * 2)] };
    },
    120,
  );
}

export function GET() {
  return respond<SatelliteSet>(async () => {
    const settled = await Promise.allSettled(SOURCES.map(loadGroup));
    const groups = settled.map((s) => (s.status === "fulfilled" ? s.value : null));
    const ok = groups.filter((g) => g !== null);
    if (!ok.length) throw new Error("celestrak.org did not respond");

    const seen = new Set([ISS]);
    const satellites = groups.flatMap((g, i) => {
      const unique = (g?.data ?? []).filter((s) => {
        const id = catalogId(s);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      return sample(unique, SOURCES[i].take);
    });
    const iss = ok.flatMap((g) => g.data).find((s) => catalogId(s) === ISS) ?? null;
    const missing = SOURCES.filter((_, i) => !groups[i]).map((s) => s.group);
    return {
      data: { iss, satellites },
      stale: missing.length > 0 || ok.some((g) => g.stale),
      fetchedAt: Math.min(...ok.map((g) => g.fetchedAt)),
      note: missing.length ? `CelesTrak is not serving: ${missing.join(", ")}` : undefined,
    };
  });
}
