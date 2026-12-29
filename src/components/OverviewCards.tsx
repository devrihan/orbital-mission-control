"use client";

import { ArrowUpRight, BookOpen, Newspaper, Radio, Rocket, Sparkles, Telescope, Users, Zap } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { Feed } from "@/hooks/useFeed";
import { useNow } from "@/hooks/useNow";
import { ago, kpLevel, lat, launchClock, lng, pending, utcStamp } from "@/lib/format";
import { crewMeaning, issMeaning, kpMeaning, launchMeaning, trendMeaning } from "@/lib/meaning";
import { usePlace } from "@/hooks/usePlace";
import { locate, toSatrec } from "@/lib/orbit";
import type { PadSite } from "@/lib/pads";
import { clock, dayName, type Pass, type Place } from "@/lib/sky";
import type { Astronaut, IssPosition, KpReading, Launch, NewsItem, SatelliteSet } from "@/lib/spaceApis";
import { AgencyBadge } from "./LaunchesView";
import Meaning from "./Meaning";
import type { View } from "./MissionControl";
import { CardTitle, Ticking } from "./ui";

const glow = (color: string, x = "50%") => ({ "--glow": color, "--glow-x": x }) as CSSProperties;

function OpenButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="-m-3 block p-3 text-neutral-300 hover:text-white">
      <ArrowUpRight size={20} />
    </button>
  );
}

const None = ({ loading, children }: { loading: boolean; children: ReactNode }) => (
  <p className="mt-4 text-sm text-neutral-400">{loading ? "Connecting" : children}</p>
);

export default function OverviewCards({ iss, satellites, crew, launches, kp, news, brief, place, pass, sites, onShowSite, onOpen }: {
  iss: Feed<IssPosition>;
  satellites: Feed<SatelliteSet>;
  crew: Feed<Astronaut[]>;
  launches: Feed<Launch[]>;
  kp: Feed<KpReading[]>;
  news: Feed<NewsItem[]>;
  brief: string[];
  place: Place | null;
  pass: Pass | null;
  sites: PadSite[];
  onShowSite: (id: string) => void;
  onOpen: (v: View) => void;
}) {
  return (
    <div className="mx-3 mb-4 min-h-0 lg:m-0 lg:overflow-y-auto lg:py-5 lg:pr-8">
      <QuickLook crew={crew} launches={launches} kp={kp} place={place} pass={pass} onOpen={onOpen} />
      <div className="grid min-h-full gap-3 border-white/10 sm:grid-cols-2 lg:rounded-[2rem] lg:border lg:bg-neutral-950/70 lg:p-3 lg:grid-rows-[auto_auto_auto_auto_1fr]">
        <Briefing lines={brief} onOpen={() => onOpen("tonight")} />
        <Geomagnetic kp={kp} onOpen={() => onOpen("weather")} />
        <OrbitTracker iss={iss} satellites={satellites} />
        <NextLaunch launches={launches} sites={sites} onShowSite={onShowSite} onOpen={() => onOpen("launches")} />
        <CrewCard crew={crew} />
        <LatestNews news={news} onOpen={() => onOpen("news")} />
        <KpTrend kp={kp} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------ phone at-a-glance */

/** The day's headline numbers, on the first phone screen beneath the globe. */
function QuickLook({ crew, launches, kp, place, pass, onOpen }: {
  crew: Feed<Astronaut[]>;
  launches: Feed<Launch[]>;
  kp: Feed<KpReading[]>;
  place: Place | null;
  pass: Pass | null;
  onOpen: (view: View) => void;
}) {
  const now = useNow();
  const next = launches.data && now ? pending(launches.data, now)[0] : null;
  const reading = kp.data?.at(-1);
  const level = reading && kpLevel(reading.kp);
  const tile = "card flex min-w-0 flex-col items-start p-4 text-left active:border-white/30";
  const label = "flex items-center gap-2 text-sm text-neutral-300";
  const value = "mt-1.5 whitespace-nowrap text-xl leading-tight tabular-nums text-white min-[420px]:text-2xl";
  const note = "mt-0.5 w-full truncate text-sm text-neutral-400";
  return (
    <div className="mb-3 grid grid-cols-2 gap-3 lg:hidden">
      <button type="button" className={tile} onClick={() => onOpen("launches")}>
        <span className={label}><Rocket size={16} aria-hidden />Next launch</span>
        <span className={value}>{next ? launchClock(next, now) : "--"}</span>
        <span className={note}>{next?.name ?? (launches.failed ? "Schedule unavailable" : "Loading")}</span>
      </button>
      <button type="button" className={tile} onClick={() => onOpen("tonight")}>
        <span className={label}><Telescope size={16} aria-hidden />See the ISS</span>
        <span className={value}>{place && pass ? clock(pass.start, place) : place ? "Not soon" : "Set city"}</span>
        <span className={note}>{place && pass ? `${dayName(pass.start, place)}, ${place.name}` : place ? "No pass in ten days" : "Find your next pass"}</span>
      </button>
      <button type="button" className={tile} onClick={() => onOpen("weather")}>
        <span className={label}><Sparkles size={16} aria-hidden />Space weather</span>
        <span className={value}>{reading ? `Kp ${reading.kp.toFixed(1)}` : "--"}</span>
        <span className={note}>
          {level && <span className="mr-1.5 inline-block size-2 rounded-full" style={{ backgroundColor: level.color }} aria-hidden />}
          {level?.label ?? (kp.failed ? "Reading unavailable" : "Loading")}
        </span>
      </button>
      <button type="button" className={tile} onClick={() => document.getElementById("crew")?.scrollIntoView({ behavior: "smooth", block: "center" })}>
        <span className={label}><Users size={16} aria-hidden />In space now</span>
        <span className={value}>{crew.data ? `${crew.data.length} people` : "--"}</span>
        <span className={note}>{crew.data ? "See who they are" : crew.failed ? "Roster unavailable" : "Loading"}</span>
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- briefing */

function Briefing({ lines, onOpen }: { lines: string[]; onOpen: () => void }) {
  return (
    <section className="card p-5 sm:col-span-2">
      <CardTitle icon={<BookOpen size={20} />} title="Today in space" action={<OpenButton label="Open tonight's sky" onClick={onOpen} />} />
      <p className="mt-2 min-h-[4.5em] text-pretty leading-relaxed text-neutral-100">{lines.length ? lines.join(" ") : "Gathering today's data"}</p>
    </section>
  );
}

/* ------------------------------------------------------------ geomagnetic */

/** Shallow arc spanning the card, 0 to 9. */
function arcPoint(v: number, r: number) {
  const a = Math.PI * (1.17 + (v / 9) * 0.66);
  return `${(150 + r * Math.cos(a)).toFixed(1)} ${(178 + r * Math.sin(a)).toFixed(1)}`;
}
const arcPath = (from: number, to: number) => `M${arcPoint(from, 160)}A160 160 0 0 1 ${arcPoint(to, 160)}`;

function Geomagnetic({ kp, onOpen }: { kp: Feed<KpReading[]>; onOpen: () => void }) {
  const reading = kp.data?.at(-1);
  const level = reading && kpLevel(reading.kp);
  const place = usePlace();
  return (
    <section className="card card-lit relative overflow-hidden p-5" style={glow(level?.color ?? "#525252")}>
      <CardTitle icon={<Sparkles size={20} />} title="Geomagnetic level" feed={kp} action={<OpenButton label="Open space weather" onClick={onOpen} />} />
      {reading && level ? (
        <>
          <p className="mt-2 text-center text-3xl text-white">
            <span className="text-base text-neutral-400">Kp </span>{reading.kp.toFixed(2)}
          </p>
          <p className="mx-auto mt-1 w-fit rounded-full border border-white/15 bg-white/10 px-3 py-0.5 text-sm text-white">{level.label}</p>
          <svg viewBox="0 0 300 92" className="-mt-2 w-full" role="img" aria-label={`Kp ${reading.kp.toFixed(2)} out of 9`}>
            <path d={arcPath(0, 9)} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth={5} />
            {[[0, 3.67, "#86EF6B"], [3.67, 6, "#FF7A3D"], [6, 9, "#FF4D5E"]].map(([from, to, color]) =>
              reading.kp > Number(from) ? (
                <path key={color} d={arcPath(Number(from), Math.min(Number(to), reading.kp))} fill="none" stroke={String(color)} strokeWidth={5} />
              ) : null,
            )}
            <path d={`M${arcPoint(reading.kp, 166)}L${arcPoint(reading.kp, 118)}`} stroke="#fff" strokeWidth={1.5} />
          </svg>
          <Meaning className="mt-4">{kpMeaning(reading.kp, place)}</Meaning>
        </>
      ) : <None loading={kp.loading}>NOAA&apos;s Kp feed is not responding.</None>}
    </section>
  );
}

/* ----------------------------------------------------------- orbit tracker */

const RINGS = [{ km: 420, r: 40 }, { km: 1200, r: 60 }, { km: 20200, r: 88 }];
const ringRadius = (km: number) => {
  if (km <= 1200) return 40 + ((km - 420) / 780) * 20;
  return 60 + (Math.log(km / 1200) / Math.log(20200 / 1200)) * 28;
};
/** Seen from above the north pole, with 0 degrees longitude at the bottom. */
const plot = (longitude: number, km: number) => {
  const a = ((longitude - 90) * Math.PI) / 180;
  const r = Math.min(94, ringRadius(km));
  return { x: 100 + r * Math.cos(a), y: 100 - r * Math.sin(a) };
};
const GROUP_COLOR = { Starlink: "#38BDF8", GPS: "#DB2777", "Earth observation": "#10B981", Notable: "#E2E8F0" };

function OrbitTracker({ iss, satellites }: { iss: Feed<IssPosition>; satellites: Feed<SatelliteSet> }) {
  const p = iss.data;
  const recs = useMemo(
    () =>
      (satellites.data?.satellites ?? [])
        .filter((_, i) => i % 4 === 0)
        .flatMap((tle) => {
          const satrec = toSatrec(tle);
          return satrec ? [{ name: tle.name, group: tle.group, satrec }] : [];
        }),
    [satellites.data],
  );
  const [dots, setDots] = useState<{ name: string; color: string; x: number; y: number }[]>([]);

  useEffect(() => {
    const step = () => {
      const date = new Date();
      setDots(
        recs.flatMap((r) => {
          const at = locate(r.satrec, date);
          return at && at.km > 150 ? [{ name: r.name, color: GROUP_COLOR[r.group], ...plot(at.lng, at.km) }] : [];
        }),
      );
    };
    step();
    const timer = setInterval(step, 5000);
    return () => clearInterval(timer);
  }, [recs]);

  const station = p && plot(p.longitude, p.altitude);
  const facts = [
    ["Velocity", p ? `${(p.velocity / 3600).toFixed(2)} km/s` : "--"],
    ["Altitude", p ? `${p.altitude.toFixed(1)} km` : "--"],
    ["Latitude", p ? lat(p.latitude) : "--"],
    ["Longitude", p ? lng(p.longitude) : "--"],
  ];

  return (
    <section className="card card-lit flex flex-col p-5 sm:row-span-2" style={glow("#FF7A3D", "50%")}>
      <CardTitle icon={<Radio size={20} />} title="ISS orbit tracker" feed={iss} />
      <svg viewBox="0 0 200 200" className="mx-auto my-3 min-h-0 w-full max-w-80 flex-1" role="img" aria-label="Station and satellites seen from above the north pole">
        <defs>
          <radialGradient id="tracker-glow">
            <stop offset="0.2" stopColor="#FF7A3D" stopOpacity={0.55} />
            <stop offset="1" stopColor="#FF7A3D" stopOpacity={0} />
          </radialGradient>
        </defs>
        <circle cx={100} cy={100} r={70} fill="url(#tracker-glow)" />
        {RINGS.map((ring) => <circle key={ring.km} cx={100} cy={100} r={ring.r} fill="none" stroke="rgb(255 255 255 / 0.2)" strokeWidth={0.7} />)}
        <circle cx={100} cy={100} r={22} fill="#0a0a0a" stroke="#fff" strokeWidth={1.2} />
        <text x={100} y={103} textAnchor="middle" fontSize={8} fill="#fff">Earth</text>
        {dots.map((d) => <circle key={d.name} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={1.7} fill={d.color}><title>{d.name}</title></circle>)}
        {station && (
          <g transform={`translate(${station.x.toFixed(1)} ${station.y.toFixed(1)})`}>
            <circle r={9} fill="#FF7A3D" opacity={0.35} />
            <circle r={5.5} fill="#FF7A3D" stroke="#fff" strokeWidth={1.2} />
            {/* Labelled on the side away from Earth */}
            <text
              x={((station.x - 100) * 0.38).toFixed(1)}
              y={((station.y - 100) * 0.38 + 3).toFixed(1)}
              textAnchor="middle"
              fontSize={8}
              fill="#fff"
            >
              ISS
            </text>
          </g>
        )}
      </svg>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-neutral-400">{k}</dt>
            <dd className="text-lg leading-tight text-white">{v}</dd>
          </div>
        ))}
      </dl>
      {p && <Meaning>{issMeaning(p)}</Meaning>}
    </section>
  );
}

/* ------------------------------------------------------------- next launch */

function NextLaunch({ launches, sites, onShowSite, onOpen }: {
  launches: Feed<Launch[]>;
  sites: PadSite[];
  onShowSite: (id: string) => void;
  onOpen: () => void;
}) {
  const now = useNow();
  const l = now && launches.data ? pending(launches.data, now)[0] : undefined;
  const site = l && sites.find((s) => s.launches.some((x) => x.id === l.id));
  return (
    <section className="card p-5">
      <CardTitle icon={<Rocket size={20} />} title="Next launch" feed={launches} action={<OpenButton label="Open all launches" onClick={onOpen} />} />
      {l ? (
        <>
          <p className="mt-3 text-[1.7rem] leading-none text-white"><Ticking>{launchClock(l, now)}</Ticking></p>
          <p className="mt-1 text-xs text-neutral-400">days, hours, minutes, seconds</p>
          <p className="mt-3 truncate text-white" title={l.name}>{l.name}</p>
          <div className="mt-2 flex items-center gap-2">
            <AgencyBadge launch={l} />
            {site && <button type="button" onClick={() => onShowSite(site.id)} className="text-sm text-neutral-300 underline decoration-white/30 underline-offset-4 hover:text-white">Show the pad</button>}
          </div>
          <Meaning>{launchMeaning(l)}</Meaning>
        </>
      ) : <None loading={launches.loading}>The launch schedule is not responding.</None>}
    </section>
  );
}

/* -------------------------------------------------------------------- crew */

function CrewCard({ crew }: { crew: Feed<Astronaut[]> }) {
  const [open, setOpen] = useState(false);
  const people = crew.data ?? [];
  const stations = [...Map.groupBy(people, (a) => a.station ?? "Free flight")];
  const colors = ["#86EF6B", "#FF7A3D", "#E5E5E5"];
  return (
    <section id="crew" className="card p-5">
      <CardTitle icon={<Users size={20} />} title="Humans in space" feed={crew} />
      {crew.data ? (
        <>
          <div className="mt-3 flex items-end gap-4">
            <span className="text-4xl leading-none text-white">{people.length}</span>
            <div className="flex h-9 flex-1 gap-1.5" aria-hidden>
              {stations.flatMap(([s, list], i) => list.map((a) => <span key={s + a.name} title={a.name} className="max-w-4 flex-1 rounded-sm" style={{ backgroundColor: colors[i % 3] }} />))}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-300">
            {stations.map(([s, list], i) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: colors[i % 3] }} aria-hidden />{s} {list.length}
              </span>
            ))}
            <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="ml-auto underline decoration-white/30 underline-offset-4 hover:text-white">
              {open ? "Hide names" : "See who"}
            </button>
          </div>
          <Meaning>{crewMeaning(people)}</Meaning>
          {open && (
            <ul className="mt-3 max-h-52 space-y-2 overflow-y-auto border-t border-white/10 pt-3">
              {people.map((a) => (
                <li key={a.name} className="flex items-center gap-3">
                  {a.image ? <img src={a.image} alt="" className="size-8 rounded-full object-cover" /> : <span className="grid size-8 place-items-center rounded-full bg-white/10 text-xs">{a.name[0]}</span>}
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-white">{a.name}</span>
                    <span className="block truncate text-xs text-neutral-400">{[a.agency, a.craft].filter(Boolean).join(", ")}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : <None loading={crew.loading}>The crew roster is not responding.</None>}
    </section>
  );
}

/* -------------------------------------------------------------------- news */

function LatestNews({ news, onOpen }: { news: Feed<NewsItem[]>; onOpen: () => void }) {
  const now = useNow();
  return (
    <section className="card min-w-0 p-5">
      <CardTitle icon={<Newspaper size={20} />} title="Latest news" feed={news} action={<OpenButton label="Open all news" onClick={onOpen} />} />
      {news.data ? (
        <ul className="mt-3 space-y-2.5">
          {news.data.slice(0, 2).map((n) => (
            <li key={n.id}>
              <a href={n.url} target="_blank" rel="noopener noreferrer" className="group block">
                <span className="line-clamp-1 text-white group-hover:underline">{n.title}</span>
                <span className="text-xs text-neutral-400">{n.site}, {now ? ago(n.published, now) : ""}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : <None loading={news.loading}>The news wire is not responding.</None>}
    </section>
  );
}

/* ---------------------------------------------------------------- Kp trend */

/** One dot per third of a Kp step, which is the resolution NOAA reports in. */
function KpTrend({ kp }: { kp: Feed<KpReading[]> }) {
  const [hover, setHover] = useState<number | null>(null);
  const readings = (kp.data ?? []).slice(-40);
  const peak = readings.reduce((best, r, i) => (r.kp > (readings[best]?.kp ?? -1) ? i : best), 0);
  const active = hover ?? peak;
  const shown = readings[active];
  const rows = Math.max(15, ...readings.map((r) => Math.round(r.kp * 3)));

  return (
    <section className="card card-lit flex min-h-72 flex-col p-5 sm:col-span-2" style={glow(shown ? kpLevel(shown.kp).color : "#525252", `${((active + 0.5) / Math.max(1, readings.length)) * 100}%`)}>
      <CardTitle icon={<Zap size={20} />} title="Geomagnetic trend" feed={kp} />
      {shown ? (
        <>
          <p className="mt-1 text-neutral-400">
            <span className="mr-2 text-3xl text-white">{readings[peak].kp.toFixed(2)}</span>
            peak Kp over the last five days
          </p>
          <div className="relative mt-4 flex min-h-36 flex-1 items-stretch" onPointerLeave={() => setHover(null)}>
            {readings.map((r, i) => {
              const n = Math.max(1, Math.round(r.kp * 3));
              const color = i === active ? kpLevel(r.kp).color : r.kp >= 3.67 ? "#FF7A3D" : "#D4D4D4";
              return (
                <button
                  key={r.time}
                  type="button"
                  aria-label={`${utcStamp(r.time)}, Kp ${r.kp.toFixed(2)}, ${kpLevel(r.kp).label}`}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="flex min-w-0 flex-1 flex-col-reverse items-center rounded"
                >
                  {Array.from({ length: rows }, (_, d) => (
                    <span key={d} className="grid min-h-0 w-full flex-1 place-items-center">
                      {d < n && <span className="size-[0.32rem] rounded-full" style={{ backgroundColor: color }} />}
                    </span>
                  ))}
                </button>
              );
            })}
            <div
              className="pointer-events-none absolute top-0 rounded-2xl bg-white px-3.5 py-2 text-black shadow-lg shadow-black/40"
              style={active > readings.length / 2 ? { right: `${(1 - active / readings.length) * 100 + 1}%` } : { left: `${((active + 1) / readings.length) * 100 + 1}%` }}
            >
              <p className="text-xs font-normal text-neutral-600">{utcStamp(shown.time).slice(5)}</p>
              <p className="font-normal">Kp {shown.kp.toFixed(2)}, {kpLevel(shown.kp).label.toLowerCase()}</p>
            </div>
          </div>
          <div className="mt-2 flex text-sm text-neutral-400" aria-hidden>
            {readings.map((r) => (
              <span key={r.time} className="min-w-0 flex-1 whitespace-nowrap">
                {new Date(r.time).getUTCHours() === 0 ? new Date(r.time).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }) : ""}
              </span>
            ))}
          </div>
          <Meaning>{trendMeaning(readings)}</Meaning>
        </>
      ) : <None loading={kp.loading}>NOAA&apos;s Kp feed is not responding.</None>}
    </section>
  );
}
