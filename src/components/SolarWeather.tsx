"use client";

import { ShieldCheck, TriangleAlert } from "lucide-react";
import { useState, type PointerEvent } from "react";
import { useFeed, type Feed } from "@/hooks/useFeed";
import { kpLevel, utcStamp } from "@/lib/format";
import { getSolarWind, type KpReading, type WindReading } from "@/lib/spaceApis";
import { usePlace } from "@/hooks/usePlace";
import { kpMeaning, trendMeaning, windMeaning } from "@/lib/meaning";
import AsteroidRadar from "./AsteroidRadar";
import Meaning from "./Meaning";
import { Empty, SignalPill, Skeleton } from "./ui";

export default function SolarWeather({ kp }: { kp: Feed<KpReading[]> }) {
  const wind = useFeed("solar-wind", getSolarWind, { ttlMinutes: 2, pollSeconds: 120 });
  const latest = kp.data?.at(-1);
  const place = usePlace();

  return (
    <>
    <div className="grid gap-4 lg:grid-cols-[19rem_1fr_1.3fr]">
      <div className="card p-5">
        <Heading title="Planetary Kp index" feed={kp} />
        {latest ? <><Gauge reading={latest} /><Meaning>{kpMeaning(latest.kp, place)}</Meaning></> : kp.loading ? <Skeleton rows={3} /> : <Empty>NOAA&apos;s Kp feed is not responding.</Empty>}
      </div>
      <div className="card flex min-w-0 flex-col p-5">
        <Heading title="Kp, last three days" />
        {kp.data && <KpHistory readings={kp.data.slice(-24)} />}
        {latest && <StormAlert kp={latest.kp} />}
        {kp.data && <Meaning>{trendMeaning(kp.data.slice(-24))}</Meaning>}
      </div>
      <div className="card min-w-0 p-5">
        <Heading title="Solar wind at L1, last three hours" feed={wind} />
        {wind.data ? (
          <div className="space-y-6">
            <WindChart readings={wind.data} field="speed" label="Plasma speed" unit="km/s" digits={0} />
            <WindChart readings={wind.data} field="density" label="Proton density" unit="p/cm³" digits={1} />
            <Meaning>{windMeaning(wind.data)}</Meaning>
          </div>
        ) : wind.loading ? <Skeleton rows={3} /> : <Empty>NOAA&apos;s solar wind feed is not responding.</Empty>}
      </div>
    </div>
    <section aria-labelledby="asteroids" className="mt-10">
      <h2 id="asteroids" className="mb-2 text-3xl font-light text-white">Near-Earth asteroids</h2>
      <AsteroidRadar />
    </section>
    </>
  );
}

function Heading({ title, feed }: { title: string; feed?: Feed<unknown> }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <h3 className="text-lg font-light text-white">{title}</h3>
      {feed && <SignalPill feed={feed} />}
    </div>
  );
}

const polar = (angle: number, r: number) => [100 + r * Math.cos(angle), 100 + r * Math.sin(angle)];
const arc = (from: number, to: number) => {
  const [x1, y1] = polar(Math.PI * (1 + from / 9), 84);
  const [x2, y2] = polar(Math.PI * (1 + to / 9), 84);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A84 84 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

function Gauge({ reading }: { reading: KpReading }) {
  const level = kpLevel(reading.kp);
  const angle = Math.PI * (1 + Math.min(9, reading.kp) / 9);
  const [nx, ny] = polar(angle, 66);
  return (
    <div className="text-center">
      <svg viewBox="0 0 200 116" className="mx-auto w-full max-w-72" role="img" aria-label={`Kp ${reading.kp.toFixed(2)} of 9, ${level.label}`}>
        {Array.from({ length: 9 }, (_, i) => (
          <path
            key={i}
            d={arc(i + 0.05, i + 0.95)}
            fill="none"
            strokeWidth={12}
            stroke={kpLevel(i + 1).color}
            opacity={reading.kp > i ? 1 : 0.22}
          />
        ))}
        <line x1={100} y1={100} x2={nx.toFixed(2)} y2={ny.toFixed(2)} stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" />
        <circle cx={100} cy={100} r={5} fill="#FFFFFF" />
        <text x={16} y={114} textAnchor="middle" fontSize={10} fill="#A3A3A3">0</text>
        <text x={184} y={114} textAnchor="middle" fontSize={10} fill="#A3A3A3">9</text>
      </svg>
      <p className="text-3xl font-medium text-neutral-50">{reading.kp.toFixed(2)}</p>
      <p className="text-base text-neutral-300">{level.label}</p>
      <p className="mt-1 text-xs text-neutral-400">3 h from {utcStamp(reading.time)}</p>
    </div>
  );
}

function KpHistory({ readings }: { readings: KpReading[] }) {
  const [active, setActive] = useState<number | null>(null);
  const shown = active === null ? null : readings[active];
  return (
    <div>
      <p className="h-5 text-xs text-neutral-400" aria-live="polite">
        {shown ? `${utcStamp(shown.time)}  Kp ${shown.kp.toFixed(2)}  ${kpLevel(shown.kp).label}` : "Tap or hover a bar for its reading"}
      </p>
      <div className="relative h-56 border-b border-neutral-600/60" onPointerLeave={() => setActive(null)}>
        <div className="absolute inset-x-0 border-t border-dashed border-neutral-500/50" style={{ bottom: `${(5 / 9) * 100}%` }}>
          <span className="absolute right-0 -top-4 text-xs text-neutral-400">Storm (Kp 5)</span>
        </div>
        <div className="absolute inset-0 flex items-end gap-0.5">
          {readings.map((r, i) => (
            <button
              key={r.time}
              type="button"
              aria-label={`${utcStamp(r.time)}: Kp ${r.kp.toFixed(2)}`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="flex h-full flex-1 items-end"
            >
              <span
                className="w-full rounded-t"
                style={{
                  height: `${Math.max(1.5, (r.kp / 9) * 100)}%`,
                  backgroundColor: kpLevel(r.kp).color,
                  opacity: active === null || active === i ? 1 : 0.45,
                }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-xs text-neutral-400">
        <span>{readings[0] && utcStamp(readings[0].time).slice(5, 16)}</span>
        <span>{readings.length > 0 && utcStamp(readings[readings.length - 1].time).slice(5, 16)} UTC</span>
      </div>
    </div>
  );
}

function StormAlert({ kp }: { kp: number }) {
  const level = kpLevel(kp);
  const storm = level.scale !== "G0";
  const edge = Math.round(66.5 - 2 * kp);
  return (
    <div className="mt-4 flex gap-3 rounded-2xl border p-4" style={{ borderColor: `${level.color}80`, backgroundColor: `${level.color}14` }}>
      <span style={{ color: level.color }} aria-hidden>{storm ? <TriangleAlert size={18} /> : <ShieldCheck size={18} />}</span>
      <div className="text-base">
        <p className="font-medium text-neutral-100">
          {storm ? `Geomagnetic storm in progress: ${level.scale} (${level.label.toLowerCase()})` : "No geomagnetic storm"}
        </p>
        <p className="mt-0.5 text-sm text-neutral-400">
          Aurora may be overhead down to about {edge}° magnetic latitude, estimated from Kp.
        </p>
      </div>
    </div>
  );
}

function WindChart({ readings, field, label, unit, digits }: {
  readings: WindReading[];
  field: "speed" | "density";
  label: string;
  unit: string;
  digits: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const points = readings.flatMap((r) => {
    const v = r[field];
    return v === null ? [] : [{ time: r.time, v }];
  });
  if (points.length < 2) return <p className="text-base text-neutral-400">{label}: not enough readings yet.</p>;

  const last = points[points.length - 1];
  const t0 = points[0].time;
  const lo = Math.min(...points.map((p) => p.v));
  const hi = Math.max(...points.map((p) => p.v));
  const span = hi - lo || 1;
  const x = (t: number) => ((t - t0) / (last.time - t0)) * 100;
  const y = (v: number) => 92 - ((v - lo) / span) * 84;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.time).toFixed(2)} ${y(p.v).toFixed(2)}`).join("");
  const shown = active === null ? last : points[Math.min(active, points.length - 1)];

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = t0 + ((e.clientX - box.left) / box.width) * (last.time - t0);
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(p.time - t) < Math.abs(points[best].time - t)) best = i;
    });
    setActive(best);
  };

  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-sm text-neutral-400">{label}</span>
        <span className="text-xl font-medium text-neutral-50">{shown.v.toFixed(digits)}</span>
        <span className="text-sm text-neutral-400">{unit}</span>
        <span className="ml-auto text-xs text-neutral-400">{utcStamp(shown.time).slice(11)}</span>
      </div>
      <div className="mt-1 flex gap-2">
        <div
          className="relative h-36 flex-1 touch-pan-y border-y border-neutral-700/50"
          onPointerMove={onMove}
          onPointerLeave={() => setActive(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full" role="img" aria-label={`${label}, from ${lo.toFixed(digits)} to ${hi.toFixed(digits)} ${unit}, now ${last.v.toFixed(digits)}`}>
            <path d={path} fill="none" stroke="#FF7A3D" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {active !== null && (
            <span className="pointer-events-none absolute inset-y-0 border-l border-neutral-400/60" style={{ left: `${x(shown.time)}%` }} />
          )}
          <span
            className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ember ring-2 ring-[#141414]"
            style={{ left: `${x(shown.time)}%`, top: `${y(shown.v)}%` }}
          />
        </div>
        <div className="flex w-12 flex-col justify-between text-xs text-neutral-400">
          <span>{hi.toFixed(digits)}</span>
          <span>{lo.toFixed(digits)}</span>
        </div>
      </div>
    </div>
  );
}
