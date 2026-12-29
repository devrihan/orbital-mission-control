"use client";

import { Moon, Orbit, Satellite, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { useHour, useNow } from "@/hooks/useNow";
import { usePlace } from "@/hooks/usePlace";
import { countdown } from "@/lib/format";
import {
  brightness,
  clock,
  dayName,
  moonInfo,
  nightAt,
  planetsTonight,
  showerRate,
  upcomingShowers,
  type MoonInfo,
  type Pass,
  type Place,
} from "@/lib/sky";
import Meaning from "./Meaning";
import PlacePicker from "./PlacePicker";
import { CardTitle, Empty, Ticking } from "./ui";

export default function TonightView({ passes, ready }: { passes: Pass[]; ready: boolean }) {
  const place = usePlace();
  const hour = useHour();
  if (!hour) return null;
  return (
    <>
      <div className="mb-5"><PlacePicker /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Passes passes={passes} ready={ready} place={place} />
        <MoonCard hour={hour} place={place} />
        <Meteors hour={hour} place={place} />
        <Planets hour={hour} place={place} />
      </div>
    </>
  );
}

const NeedsCity = ({ what }: { what: string }) => (
  <p className="mt-4 text-neutral-300">Enter your city above to see {what}.</p>
);

function Passes({ passes, ready, place }: { passes: Pass[]; ready: boolean; place: Place | null }) {
  const now = useNow();
  const upcoming = passes.filter((p) => p.end > now);
  const next = upcoming[0];
  const overhead = next && now >= next.start;
  return (
    <section className="card card-lit min-w-0 p-5 sm:p-6" style={{ "--glow": "#FF7A3D" } as React.CSSProperties}>
      <CardTitle icon={<Satellite size={20} />} title="When can I see the ISS?" />
      {!place ? <NeedsCity what="when the station passes over you" />
      : !ready ? <p className="mt-4 text-neutral-300">Waiting for the station&apos;s orbit data.</p>
      : !next ? <p className="mt-4 text-neutral-300">No visible passes over {place.name} in the next ten days. Passes come in clusters of a week or two, so check back soon.</p>
      : (
        <>
          <p className="mt-4 text-4xl text-white">
            {overhead ? "Look up now" : <Ticking>{countdown(new Date(next.start).toISOString(), now)}</Ticking>}
          </p>
          <p className="mt-2 max-w-prose text-lg leading-snug text-neutral-100">
            {dayName(next.start, place)} at {clock(next.start, place)}. {next.from === next.to ? `Look ${next.from}; it stays in that part of the sky.` : `Look ${next.from}, then follow it to the ${next.to}.`} It {height(next.maxAltitude)} and stays in view for {length(next)}.
          </p>
          <p className="mt-1 text-neutral-300">{brightness(next.magnitude)}</p>
          {upcoming.length > 1 && (
            <table className="mt-5 w-full text-left text-sm">
              <thead className="text-neutral-400">
                <tr><th className="py-1.5 font-light">Later passes</th><th className="font-light">Path</th><th className="font-light">Highest</th><th className="font-light">In view</th></tr>
              </thead>
              <tbody className="text-neutral-100">
                {upcoming.slice(1, 6).map((p) => (
                  <tr key={p.start} className="border-t border-white/8">
                    <td className="py-2">{dayName(p.start, place)}, {clock(p.start, place)}</td>
                    <td>{p.from === p.to ? `stays ${p.from}` : `${p.from} to ${p.to}`}</td>
                    <td>{Math.round(p.maxAltitude)}°</td>
                    <td>{length(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Meaning className="mt-4">The ISS looks like a very bright, steady star gliding across the sky. It makes no sound and does not blink; if it blinks, it is a plane. You only see it just after dusk or before dawn, when your sky is dark but the station is still in sunlight. Passes more than a few days away can shift by a minute or so.</Meaning>
        </>
      )}
    </section>
  );
}

const height = (deg: number) => (deg > 65 ? "passes almost overhead" : deg > 35 ? `climbs about halfway up the sky (${Math.round(deg)}°)` : `keeps low, reaching ${Math.round(deg)}° above the horizon,`);
const length = (p: Pass) => {
  const m = Math.round((p.end - p.start) / 60_000);
  return m < 1 ? "under a minute" : `${m} minute${m === 1 ? "" : "s"}`;
};

/** Lit part of the disc; mirrored for the southern hemisphere. */
function MoonDisc({ moon, south }: { moon: MoonInfo; south: boolean }) {
  const k = Math.cos((moon.angle * Math.PI) / 180);
  const waxing = moon.angle < 180;
  // Outer limb on the lit side, then back along the terminator.
  const path = `M50 6A44 44 0 0 ${waxing ? 1 : 0} 50 94A${Math.abs(44 * k).toFixed(2)} 44 0 0 ${waxing === k > 0 ? 0 : 1} 50 6Z`;
  return (
    <svg viewBox="0 0 100 100" className="size-24 shrink-0 sm:size-32" role="img" aria-label={`${moon.name}, ${Math.round(moon.lit * 100)} percent lit`}>
      <circle cx={50} cy={50} r={44} fill="#262626" />
      <g transform={south ? "rotate(180 50 50)" : undefined}><path d={path} fill="#F5F1E6" /></g>
    </svg>
  );
}

function MoonCard({ hour, place }: { hour: number; place: Place | null }) {
  const moon = useMemo(() => moonInfo(hour, place), [hour, place]);
  const zone = place ?? { name: "", latitude: 0, longitude: 0, timezone: "UTC" };
  const bright = moon.lit > 0.6;
  return (
    <section className="card min-w-0 p-5 sm:p-6">
      <CardTitle icon={<Moon size={20} />} title="The Moon tonight" />
      <div className="mt-4 flex items-center gap-5 sm:gap-6">
        <MoonDisc moon={moon} south={zone.latitude < 0} />
        <div>
          <p className="text-2xl text-white sm:text-3xl">{moon.name}</p>
          <p className="text-neutral-300">{Math.round(moon.lit * 100)}% lit</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-sm">
            {place && <><dt className="text-neutral-400">Next rise</dt><dd className="text-white">{moon.rise ? clock(moon.rise, place) : "Not in the next day"}</dd></>}
            {place && <><dt className="text-neutral-400">Next set</dt><dd className="text-white">{moon.set ? clock(moon.set, place) : "Not in the next day"}</dd></>}
            <dt className="text-neutral-400">New Moon</dt><dd className="text-white">{dayName(moon.nextNew, zone)}</dd>
            <dt className="text-neutral-400">Full Moon</dt><dd className="text-white">{dayName(moon.nextFull, zone)}</dd>
          </dl>
        </div>
      </div>
      <Meaning className="mt-4">{bright
        ? "A bright Moon washes out faint stars and meteors while it is up. It is a good time for planets and for looking at the Moon itself; binoculars show craters best along the line between light and dark."
        : "The Moon is dim enough to leave the sky dark, which is good for stars, meteors and the Milky Way. The darkest nights fall within a few days of the new Moon."}</Meaning>
    </section>
  );
}

function Meteors({ hour, place }: { hour: number; place: Place | null }) {
  const showers = useMemo(
    () => upcomingShowers(hour, place).map((s) => ({ ...s, expected: place && showerRate(s.name, s.noon, place) })),
    [hour, place],
  );
  return (
    <section className="card min-w-0 p-5 sm:p-6">
      <CardTitle icon={<Sparkles size={20} />} title="Meteor showers" />
      <ul className="mt-3 divide-y divide-white/8">
        {showers.map((s) => {
          const { days } = s;
          return (
            <li key={s.name} className="py-3 first:pt-1">
              <p className="flex flex-wrap items-center gap-x-3 text-xl text-white">
                {s.name}
                {s.active && <span className="rounded-full bg-signal/20 px-2.5 py-0.5 text-xs font-normal text-signal">Active now</span>}
              </p>
              <p className="text-neutral-200">
                Peaks {days <= 0 ? "tonight" : `in ${days} day${days === 1 ? "" : "s"}`}, on the night of {new Date(s.evening).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}
              </p>
              <p className="text-sm text-neutral-300">
                {!place ? `Moon ${Math.round(s.moonLit * 100)}% lit that night`
                  : s.expected ? `Up to about ${Math.round(s.expected.rate)} an hour from a dark site near ${place.name}, best around ${clock(s.expected.best, place)}`
                  : `Not visible from ${place.name}`}
              </p>
              <p className="text-sm text-neutral-400">Dust from {s.parent}</p>
            </li>
          );
        })}
      </ul>
      <Meaning>These are the best-case numbers for a dark, clear sky away from towns, allowing for moonlight. In a city expect a tenth of that. You need no equipment: lie back, look at the widest patch of sky, and give your eyes 20 minutes to adjust.</Meaning>
    </section>
  );
}

function Planets({ hour, place }: { hour: number; place: Place | null }) {
  const data = useMemo(() => {
    if (!place) return null;
    const night = nightAt(place, hour);
    return { night, planets: night ? planetsTonight(night, place) : [] };
  }, [hour, place]);
  return (
    <section className="card min-w-0 p-5 sm:p-6">
      <CardTitle icon={<Orbit size={20} />} title="Planets you can see" />
      {!place || !data ? <NeedsCity what="which planets are up tonight" />
      : !data.night ? <Empty>The sky does not get fully dark in {place.name} at this time of year.</Empty>
      : (
        <>
          <p className="mt-3 text-sm text-neutral-400">{data.night.dusk <= hour ? "Dark now, until" : `Dark from ${clock(data.night.dusk, place)} to`} {clock(data.night.dawn, place)}</p>
          <ul className="mt-1 divide-y divide-white/8">
            {data.planets.map((p) => (
              <li key={p.name} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="text-xl text-white">{p.name}</span>
                <span className="text-right text-sm text-neutral-200">
                  Best at {clock(p.best, place)}, {p.altitude > 75 ? "almost overhead" : `${Math.round(p.altitude)}° up in the ${p.direction}`}
                </span>
              </li>
            ))}
          </ul>
          {!data.planets.length && <Empty>No naked-eye planet climbs high enough tonight.</Empty>}
          <Meaning>Planets shine steadily while stars twinkle. Listed brightest first. Your fist held at arm&apos;s length covers about 10° of sky, so 40° up is four fists above the horizon.</Meaning>
        </>
      )}
    </section>
  );
}
