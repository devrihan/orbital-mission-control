"use client";

import { Bell, Orbit, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFeed, type Feed } from "@/hooks/useFeed";
import { useHour, useNow } from "@/hooks/useNow";
import { usePlace } from "@/hooks/usePlace";
import { briefing } from "@/lib/meaning";
import { toSatrec } from "@/lib/orbit";
import { padSites } from "@/lib/pads";
import { upcomingShowers, visiblePasses } from "@/lib/sky";
import {
  getAsteroids,
  getAstronauts,
  getIssPosition,
  getKpIndex,
  getLaunches,
  getNews,
  getSatellites,
} from "@/lib/spaceApis";
import ExploreView from "./ExploreView";
import GlobeStage from "./GlobeStage";
import LaunchesView from "./LaunchesView";
import NewsWire from "./NewsWire";
import OverviewCards from "./OverviewCards";
import PostcardStudio from "./PostcardStudio";
import SolarSystem from "./SolarSystem";
import SolarWeather from "./SolarWeather";
import TabBar from "./TabBar";
import TonightView from "./TonightView";
import { SignalPill } from "./ui";

export type View = "overview" | "solar" | "tonight" | "launches" | "weather" | "mars" | "explore" | "news";

const VIEWS: { id: View; label: string; title: string; intro: string }[] = [
  { id: "overview", label: "Overview", title: "Orbital Mission Control", intro: "Everything in orbit, live" },
  { id: "solar", label: "Solar system", title: "Solar system", intro: "Drag to look around, scroll to zoom, click a planet to visit it" },
  { id: "tonight", label: "Tonight", title: "Tonight's sky", intro: "What is worth going outside for, from where you live" },
  { id: "launches", label: "Launches", title: "Launches", intro: "The next rockets off the ground, worldwide" },
  { id: "weather", label: "Space weather", title: "Space weather", intro: "Solar wind, geomagnetic activity and the asteroids passing Earth today" },
  { id: "mars", label: "Mars studio", title: "Cosmos and Mars", intro: "Today's astronomy picture, and postcards from two rovers" },
  { id: "explore", label: "Explore", title: "Explore", intro: "You on other planets, and the two most distant things we ever made" },
  { id: "news", label: "News", title: "Space news", intro: "Breaking news, mission blogs and ISS reports" },
];

export default function MissionControl() {
  const iss = useFeed("iss", getIssPosition, { ttlMinutes: 0.06, pollSeconds: 5 });
  const crew = useFeed("astronauts", getAstronauts, { ttlMinutes: 180, pollSeconds: 3600 });
  const launches = useFeed("launches-v2", getLaunches, { ttlMinutes: 20, pollSeconds: 300 });
  const kp = useFeed("kp", getKpIndex, { ttlMinutes: 10, pollSeconds: 300 });
  const satellites = useFeed("satellites", getSatellites, { ttlMinutes: 120, pollSeconds: 1800 });
  const news = useFeed("news-all", () => getNews("all", ""), { ttlMinutes: 10, pollSeconds: 300 });

  const asteroids = useFeed("asteroids", getAsteroids, { ttlMinutes: 60, pollSeconds: 1800 });

  const place = usePlace();
  const hour = useHour();
  const passes = useMemo(() => {
    const satrec = satellites.data?.iss && toSatrec(satellites.data.iss);
    return satrec && place && hour ? visiblePasses(satrec, place, hour) : [];
  }, [satellites.data, place, hour]);
  const brief = useMemo(
    () =>
      hour
        ? briefing({
            now: hour,
            crew: crew.data,
            launches: launches.data,
            kp: kp.data,
            asteroids: asteroids.data,
            place,
            pass: passes.find((p) => p.start > hour + 3_600_000) ?? null,
            shower: upcomingShowers(hour, place)[0] ?? null,
          })
        : [],
    [hour, crew.data, launches.data, kp.data, asteroids.data, place, passes],
  );

  const [view, setView] = useState<View>("overview");
  const [siteId, setSiteId] = useState<string | null>(null);
  const sites = useMemo(() => padSites(launches.data ?? []), [launches.data]);
  const current = VIEWS.find((v) => v.id === view) ?? VIEWS[0];

  const showSite = (id: string) => {
    setSiteId(id);
    setView("overview");
    window.scrollTo({ top: 0 });
  };

  const openView = (next: View) => {
    setView(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:h-screen lg:min-h-[46rem] lg:pb-0">
      <header className="relative z-30 flex flex-wrap items-center gap-x-4 gap-y-3 px-5 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-8 lg:pt-5">
        <span className="flex items-center gap-2.5 text-xl text-white">
          <Orbit size={26} aria-hidden />
          Mission Control
        </span>
        <nav aria-label="Main" className="hidden lg:mx-auto lg:block">
          <ul className="flex w-max rounded-full border border-white/10 bg-neutral-900/80 p-1 backdrop-blur-md">
            {VIEWS.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  aria-current={view === v.id ? "page" : undefined}
                  onClick={() => setView(v.id)}
                  className={`rounded-full px-3.5 py-2 text-[0.95rem] transition-colors xl:px-4 ${
                    view === v.id ? "bg-white font-normal text-black" : "text-neutral-300 hover:text-white"
                  }`}
                >
                  {v.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2.5 lg:ml-0">
          <button type="button" className="round-btn" aria-label="Search news" onClick={() => openView("news")}>
            <Search size={18} />
          </button>
          <Alerts
            feeds={[
              ["ISS position", iss],
              ["Satellites", satellites],
              ["Launch schedule", launches],
              ["Crew roster", crew],
              ["Geomagnetic index", kp],
              ["News wire", news],
              ["Asteroids", asteroids],
            ]}
          />
          <Clock />
        </div>
      </header>

      {view === "overview" ? (
        <main className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <GlobeStage
            title={current.title}
            intro={current.intro}
            iss={iss}
            satellites={satellites}
            sites={sites}
            selectedSite={sites.find((s) => s.id === siteId) ?? null}
            onSelectSite={setSiteId}
          />
          <OverviewCards
            iss={iss}
            satellites={satellites}
            crew={crew}
            launches={launches}
            kp={kp}
            news={news}
            brief={brief}
            place={place}
            pass={passes.find((p) => p.start > hour + 3_600_000) ?? null}
            sites={sites}
            onShowSite={showSite}
            onOpen={openView}
          />
        </main>
      ) : view === "solar" ? (
        <SolarSystem title={current.title} intro={current.intro} />
      ) : (
        <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-5 lg:px-8 lg:pt-8">
          <h1 className="text-4xl font-light text-white xl:text-5xl">{current.title}</h1>
          <p className="mb-6 mt-1.5 text-neutral-400">{current.intro}</p>
          {view === "tonight" && <TonightView passes={passes} ready={Boolean(satellites.data?.iss)} />}
          {view === "explore" && <ExploreView />}
          {view === "launches" && <LaunchesView launches={launches} sites={sites} onShowSite={showSite} />}
          {view === "weather" && <SolarWeather kp={kp} />}
          {view === "mars" && <PostcardStudio />}
          {view === "news" && <NewsWire />}
        </main>
      )}
      <TabBar views={VIEWS} view={view} onOpen={openView} />
    </div>
  );
}

function Clock() {
  const now = useNow();
  return (
    <span className="hidden h-11 items-center rounded-full border border-white/10 bg-neutral-900/80 px-4 text-sm text-neutral-200 sm:flex">
      {now ? new Date(now).toISOString().slice(11, 16) : "--:--"} UTC
    </span>
  );
}

function Alerts({ feeds }: { feeds: [string, Feed<unknown>][] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const troubled = feeds.filter(([, f]) => f.stale || f.failed).length;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className="round-btn relative"
        aria-expanded={open}
        aria-label={troubled ? `Data feeds, ${troubled} degraded` : "Data feeds, all live"}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={18} />
        <span className={`absolute right-2.5 top-2.5 size-2 rounded-full ${troubled ? "bg-ember" : "bg-signal"}`} />
      </button>
      {open && (
        <div role="dialog" aria-label="Data feeds" className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2.5rem)] rounded-3xl border border-white/10 bg-neutral-900 p-5 shadow-2xl shadow-black">
          <h2 className="mb-3 text-lg text-white">Data feeds</h2>
          <ul className="space-y-2.5 text-sm">
            {feeds.map(([name, f]) => (
              <li key={name}>
                <span className="flex items-center justify-between gap-2">
                  <span className="text-neutral-200">{name}</span>
                  {f.stale || f.failed ? <SignalPill feed={f} /> : <span className="text-signal">{f.loading ? "Connecting" : "Live"}</span>}
                </span>
                {f.note && <span className="mt-0.5 block text-xs text-neutral-400">{f.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
