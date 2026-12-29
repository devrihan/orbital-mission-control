"use client";

import { ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useFeed } from "@/hooks/useFeed";
import { int, utcStamp } from "@/lib/format";
import { getAsteroids, type Asteroid } from "@/lib/spaceApis";
import { asteroidMeaning } from "@/lib/meaning";
import Meaning from "./Meaning";
import { Empty, Segmented, SignalPill, Skeleton } from "./ui";

const EIFFEL = 330;
const A380 = 73;
type Sort = "distance" | "size" | "speed";

const SORTS: Record<Sort, (a: Asteroid, b: Asteroid) => number> = {
  distance: (a, b) => a.missKm - b.missKm,
  size: (a, b) => b.diameterMax - a.diameterMax,
  speed: (a, b) => b.velocityKps - a.velocityKps,
};

export default function AsteroidRadar() {
  const feed = useFeed("asteroids", getAsteroids, { ttlMinutes: 60, pollSeconds: 1800 });
  const [sort, setSort] = useState<Sort>("distance");
  const rows = [...(feed.data ?? [])].sort(SORTS[sort]);
  const hazardous = rows.filter((a) => a.hazardous).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="text-base text-neutral-300">
          {feed.data
            ? `${rows.length} asteroid${rows.length === 1 ? "" : "s"} passing Earth today (UTC), ${hazardous} classed as potentially hazardous`
            : "Asteroids passing Earth today"}
        </p>
        <SignalPill feed={feed} />
        <div className="ml-auto">
          <Segmented
            label="Sort asteroids"
            value={sort}
            onChange={setSort}
            options={[
              { value: "distance", label: "Closest" },
              { value: "size", label: "Largest" },
              { value: "speed", label: "Fastest" },
            ]}
          />
        </div>
      </div>
      {feed.data && <Meaning className="mb-4">{asteroidMeaning(feed.data)}</Meaning>}
      {feed.loading && <Skeleton rows={4} />}
      {feed.failed && <Empty>NASA&apos;s asteroid feed is not responding.</Empty>}
      {feed.data && !rows.length && <Empty>No tracked asteroid makes a close approach today.</Empty>}
      <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {rows.map((a) => (
          <li key={a.id} className="card p-5">
            <div className="flex items-start justify-between gap-2">
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-2xl font-light text-white hover:text-ember hover:underline">
                {a.name}
              </a>
              {a.hazardous ? (
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-alert/15 px-2.5 py-1 text-xs text-red-300">
                  <TriangleAlert size={11} aria-hidden />Potentially hazardous
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-signal/10 px-2.5 py-1 text-xs text-signal">
                  <ShieldCheck size={11} aria-hidden />Not hazardous
                </span>
              )}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-neutral-400">Miss distance</dt>
                <dd className="text-xl text-white">{a.missLunar.toFixed(1)} LD</dd>
                <dd className="text-xs text-neutral-400">{int(a.missKm)} km</dd>
              </div>
              <div>
                <dt className="text-neutral-400">Velocity</dt>
                <dd className="text-xl text-white">{a.velocityKps.toFixed(1)} km/s</dd>
              </div>
              <div>
                <dt className="text-neutral-400">Closest at</dt>
                <dd className="text-xl text-white">{utcStamp(a.approach).slice(11)}</dd>
              </div>
            </dl>
            <ScaleBars asteroid={a} />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-neutral-400">
        LD is one lunar distance, 384,400 km. Size bars run to the upper estimate, with the lower estimate shown solid.
      </p>
    </div>
  );
}

/** Asteroid, Eiffel Tower and A380 on one shared linear scale. */
function ScaleBars({ asteroid: a }: { asteroid: Asteroid }) {
  const max = Math.max(EIFFEL, a.diameterMax);
  const pct = (m: number) => `${Math.max(0.6, (m / max) * 100)}%`;
  const row = "grid grid-cols-[6rem_1fr_5rem] items-center gap-2";
  return (
    <div className="mt-5 space-y-2.5 text-sm">
      <div className={row}>
        <span className="text-neutral-200">Asteroid</span>
        <div className="relative h-3">
          <div className="absolute inset-y-0 left-0 rounded-r bg-ember/35" style={{ width: pct(a.diameterMax) }} />
          <div className="absolute inset-y-0 left-0 rounded-r bg-ember" style={{ width: pct(a.diameterMin) }} />
        </div>
        <span className="text-right text-neutral-200">{int(a.diameterMin)}-{int(a.diameterMax)} m</span>
      </div>
      {([["Eiffel Tower", EIFFEL], ["Airbus A380", A380]] as const).map(([name, m]) => (
        <div key={name} className={row}>
          <span className="text-neutral-400">{name}</span>
          <div className="h-3"><div className="h-full rounded-r bg-neutral-600" style={{ width: pct(m) }} /></div>
          <span className="text-right text-neutral-400">{m} m</span>
        </div>
      ))}
    </div>
  );
}
