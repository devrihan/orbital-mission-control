"use client";

import { Download, RadioTower, Scale } from "lucide-react";
import { useState } from "react";
import { useFeed } from "@/hooks/useFeed";
import { useNow } from "@/hooks/useNow";
import { int } from "@/lib/format";
import { renderPlanetCard, WORLDS } from "@/lib/planets";
import { getVoyagers, type VoyagerTrack } from "@/lib/spaceApis";
import Meaning from "./Meaning";
import { CardTitle, Empty, Segmented, Skeleton } from "./ui";

export default function ExploreView() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <OtherWorlds />
      <Voyagers />
    </div>
  );
}

type Unit = "kg" | "lb";
const DAY = 86_400_000;

function OtherWorlds() {
  const now = useNow();
  const [weight, setWeight] = useState("");
  const [unit, setUnit] = useState<Unit>("kg");
  const [born, setBorn] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mass = Number(weight);
  const hasWeight = weight !== "" && mass > 0 && mass < 1000;
  const birth = Date.parse(born);
  const days = now && Number.isFinite(birth) && birth < now ? (now - birth) / DAY : null;
  const ready = hasWeight || days !== null;

  const rows = WORLDS.map((world) => {
    const years = days !== null && world.year ? days / world.year : null;
    const next = years !== null && world.year ? birth + Math.ceil(years) * world.year * DAY : null;
    return {
      world,
      weight: hasWeight ? `${(mass * world.gravity).toFixed(1)} ${unit}` : "",
      age: years === null ? (world.year === null && days !== null ? "As on Earth" : "") : `${years < 10 ? years.toFixed(2) : years.toFixed(1)} years`,
      birthday: next ? new Date(next).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "",
    };
  });

  const save = async () => {
    setError(null);
    try {
      const earth = [hasWeight && `${mass} ${unit}`, days !== null && `${(days / 365.25).toFixed(1)} years old`].filter(Boolean).join(" and ");
      const url = URL.createObjectURL(await renderPlanetCard(rows, `On Earth: ${earth}`));
      const a = document.createElement("a");
      a.href = url;
      a.download = "me-across-the-solar-system.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError("The card could not be made. Try again.");
    }
  };

  const field = "rounded-full border border-white/10 bg-white/5 px-4 py-2 text-white outline-none focus:border-white/40";
  return (
    <section className="card min-w-0 p-5 sm:p-6">
      <CardTitle icon={<Scale size={20} />} title="You on other planets" />
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="text-sm text-neutral-300">
          <span className="mb-1 block">Your weight on Earth</span>
          <input type="number" inputMode="decimal" min={1} max={999} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="60" className={`${field} w-28`} />
        </label>
        <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: "kg", label: "kg" }, { value: "lb", label: "lb" }]} />
        <label className="text-sm text-neutral-300">
          <span className="mb-1 block">Your date of birth</span>
          <input type="date" min="1900-01-01" value={born} onChange={(e) => setBorn(e.target.value)} className={field} />
        </label>
      </div>
      <p className="mt-2 text-xs text-neutral-400">Worked out on your device. Nothing is saved or sent.</p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left text-sm sm:text-base">
          <thead className="text-sm text-neutral-400">
            <tr><th className="py-1.5 font-light">World</th><th className="font-light">Weight</th><th className="font-light">Your age</th><th className="font-light">Next birthday</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.world.name} className="border-t border-white/8 text-neutral-100">
                <td className="py-2.5 pr-3">
                  <span className="flex items-center gap-2.5">
                    <span className="size-4 rounded-full" style={{ backgroundColor: r.world.color }} aria-hidden />
                    {r.world.name}
                  </span>
                </td>
                <td className="pr-3">{r.weight || <span className="text-neutral-400">{r.world.gravity.toFixed(2)} ×<span className="hidden sm:inline"> Earth</span></span>}</td>
                <td className="pr-3">{r.age || <span className="text-neutral-400">{r.world.year ? `${int(r.world.year)}-day year` : "As on Earth"}</span>}</td>
                <td>{r.birthday}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Meaning className="">Your body does not change, but gravity does, so a bathroom scale would read differently. Ages differ because a year is one trip around that planet&apos;s Sun-circling path: Mercury laps the Sun in 88 days, while Neptune takes 165 Earth years. Jupiter, Saturn, Uranus and Neptune have no solid surface, so those figures are for their cloud tops.</Meaning>
        <button type="button" onClick={save} disabled={!ready} className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40">
          <Download size={16} aria-hidden />Save my card
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
    </section>
  );
}

const AU_KM = 149_597_870.7;
const LIGHT_SECONDS_PER_AU = 499.004784;
const FACTS = {
  "Voyager 1": { launched: "5 September 1977", speed: "16.9 km/s", note: "Farthest object ever built. It left the Sun's bubble in 2012." },
  "Voyager 2": { launched: "20 August 1977", speed: "15.3 km/s", note: "The only craft to have visited Uranus and Neptune." },
};

function distanceAt(track: VoyagerTrack, time: number): number {
  const { points } = track;
  const i = Math.min(points.length - 2, Math.max(0, points.findIndex((p) => p.time > time) - 1));
  const [a, b] = [points[i], points[i + 1]];
  return a.au + ((b.au - a.au) * (time - a.time)) / (b.time - a.time);
}

function Voyagers() {
  const feed = useFeed("voyagers", getVoyagers, { ttlMinutes: 720, pollSeconds: 3600 });
  const now = useNow();
  return (
    <section className="card card-lit flex min-w-0 flex-col p-5 sm:p-6" style={{ "--glow": "#5B86E5" } as React.CSSProperties}>
      <CardTitle icon={<RadioTower size={20} />} title="Where are the Voyagers?" feed={feed} />
      {feed.loading && <Skeleton rows={4} />}
      {feed.failed && <Empty>JPL&apos;s tracking service is not responding.</Empty>}
      {now > 0 && feed.data?.map((track) => {
        const au = distanceAt(track, now);
        const light = au * LIGHT_SECONDS_PER_AU;
        const arrives = new Date(now + light * 1000);
        return (
          <article key={track.name} className="border-t border-white/8 py-5 first-of-type:border-0">
            <h3 className="text-neutral-300">{track.name}</h3>
            <p className="text-3xl text-white xl:text-4xl">{int(au * AU_KM)} <span className="text-lg text-neutral-300">km away</span></p>
            <div className="relative mt-4 h-1.5 rounded-full bg-white/10" role="img" aria-label={`${au.toFixed(1)} times the Earth-Sun distance; Neptune is at 30`}>
              <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-ember to-[#5B86E5]" style={{ width: `${(au / 180) * 100}%` }} />
              <span className="absolute -top-1 h-3.5 w-px bg-white" style={{ left: `${(30 / 180) * 100}%` }} />
              <span className="absolute top-3.5 -translate-x-1/2 text-xs text-neutral-300" style={{ left: `${(30 / 180) * 100}%` }}>Neptune</span>
            </div>
            <dl className="mt-9 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
              <div><dt className="text-sm text-neutral-400">Signal takes</dt><dd className="text-lg text-white">{Math.floor(light / 3600)} h {Math.floor((light % 3600) / 60)} min</dd></div>
              <div><dt className="text-sm text-neutral-400">Earth-Sun distances</dt><dd className="text-lg text-white">{au.toFixed(3)}</dd></div>
              <div><dt className="text-sm text-neutral-400">Leaving the Sun at</dt><dd className="text-lg text-white">{FACTS[track.name].speed}</dd></div>
            </dl>
            <p className="mt-3 text-sm text-neutral-300">
              Say hello now and it arrives {arrives.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })} at {arrives.toISOString().slice(11, 16)} UTC. Launched {FACTS[track.name].launched}. {FACTS[track.name].note}
            </p>
          </article>
        );
      })}
      {feed.data && <Meaning className="mt-auto">The distance is measured from Earth, so for part of each year it shrinks: Earth circles the Sun faster than the Voyagers are leaving it. They are in interstellar space but nowhere near another star. At this speed Voyager 1 needs about 40,000 years to pass one. Radio travels at the speed of light, so any reply takes twice the time shown.</Meaning>}
    </section>
  );
}
