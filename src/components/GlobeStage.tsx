"use client";

import { Crosshair, MapPin, Minus, Plus, Rotate3d, Satellite, SatelliteDish, SlidersHorizontal, SunMoon, Video, X } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Feed } from "@/hooks/useFeed";
import { useNow } from "@/hooks/useNow";
import { int, lat, launchClock, lng } from "@/lib/format";
import { heading, locate, nextLightChange, speedKmh, toSatrec } from "@/lib/orbit";
import type { PadSite } from "@/lib/pads";
import type { IssPosition, SatelliteSet, SatelliteTle } from "@/lib/spaceApis";
import type { Layers } from "./GlobeScene";
import { LaunchDetails } from "./LaunchesView";
import SatelliteCard from "./SatelliteCard";
import { Segmented, SignalPill } from "./ui";

const Message = ({ children }: { children: ReactNode }) => (
  <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-neutral-400">{children}</div>
);

const GlobeScene = dynamic(() => import("./GlobeScene"), {
  ssr: false,
  loading: () => <Message>Bringing the globe online</Message>,
});

/** WebGL can be missing or blocked; that must not take the dashboard down. */
class GlobeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Message>The 3D globe needs WebGL. Turn on hardware acceleration in your browser and reload.</Message>
    ) : (
      this.props.children
    );
  }
}

const LEGEND = [
  ["Starlink", "#38BDF8"],
  ["GPS", "#DB2777"],
  ["Earth observation", "#10B981"],
  ["Notable", "#E2E8F0"],
] as const;

function RailButton({ on, label, onClick, children }: { on?: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={`group relative grid size-11 place-items-center rounded-full transition-colors ${
        on ? "bg-white text-black" : "text-neutral-300 hover:bg-white/10 hover:text-white"
      }`}
    >
      {children}
      <span className="pointer-events-none absolute left-full z-10 ml-3 whitespace-nowrap rounded-full bg-white px-3 py-1 text-sm font-normal text-black opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </button>
  );
}

const REDUCED = "(prefers-reduced-motion: reduce)";
const watchMotion = (listener: () => void) => {
  const query = matchMedia(REDUCED);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
const motionAllowed = () => !matchMedia(REDUCED).matches;

export default function GlobeStage({ title, intro, iss, satellites, sites, selectedSite, onSelectSite }: {
  title: string;
  intro: string;
  iss: Feed<IssPosition>;
  satellites: Feed<SatelliteSet>;
  sites: PadSite[];
  selectedSite: PadSite | null;
  onSelectSite: (id: string | null) => void;
}) {
  const now = useNow();
  const callout = useRef<HTMLDivElement>(null);
  const [layers, setLayers] = useState<Layers>({ iss: true, pads: true, swarm: true, daylight: true });
  const [ride, setRide] = useState(false);
  const [rideSpeed, setRideSpeed] = useState(60);
  const [satellite, setSatellite] = useState<SatelliteTle | null>(null);
  // Turns by default, unless the device asks for less motion or the visitor has chosen.
  const motion = useSyncExternalStore(watchMotion, motionAllowed, () => false);
  const [rotateChoice, setRotateChoice] = useState<boolean | null>(null);
  const autoRotate = rotateChoice ?? motion;
  const [resetCount, setResetCount] = useState(0);
  const [zoom, setZoom] = useState(0);
  const toggle = (k: keyof Layers) => setLayers((l) => ({ ...l, [k]: !l[k] }));

  // Stable, so the globe does not re-render with the clock.
  const pickSite = useCallback((s: PadSite) => {
    setSatellite(null);
    onSelectSite(s.id);
  }, [onSelectSite]);
  const pickSatellite = useCallback((tle: SatelliteTle) => {
    onSelectSite(null);
    setSatellite(tle);
  }, [onSelectSite]);

  const satrec = useMemo(() => (satellites.data?.iss ? toSatrec(satellites.data.iss) : null), [satellites.data]);
  const course = satrec && now ? heading(satrec, now) : null;
  const next = selectedSite?.launches[0];
  const startRide = () => {
    if (!satrec) return;
    onSelectSite(null);
    setSatellite(null);
    setLayers((l) => ({ ...l, iss: true }));
    setRide(true);
    window.scrollTo({ top: 0 });
  };
  const reset = () => {
    onSelectSite(null);
    setSatellite(null);
    setResetCount((n) => n + 1);
  };
  const leaveRide = useCallback(() => setRide(false), []);

  return (
    <section aria-label="Live globe" className={ride ? "fixed inset-0 z-50 bg-black" : "relative h-[48svh] min-h-[21rem] lg:-mt-24 lg:h-auto lg:min-h-0"}>
      {/* Starts below the title so the poles never run under it */}
      <div className={ride ? "absolute inset-0" : "absolute inset-x-0 bottom-0 top-0 lg:top-28"}>
      <GlobeBoundary>
        <GlobeScene
          layers={layers}
          autoRotate={autoRotate && !ride && !satellite && !selectedSite} // hold still while something is open
          resetCount={resetCount}
          zoom={zoom}
          callout={callout}
          iss={iss.data}
          satellites={satellites.data}
          sites={sites}
          selectedSite={selectedSite}
          onSelectSite={pickSite}
          ride={ride}
          rideSpeed={rideSpeed}
          selectedSatellite={satellite}
          onSelectSatellite={pickSatellite}
        />
      </GlobeBoundary>

      {!ride && <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black to-transparent" />}

      {/* Pinned to the station by GlobeScene, once per frame */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div ref={callout} className="absolute left-0 top-0 opacity-0 transition-opacity duration-300">
          {layers.iss && !ride && iss.data && (
            <>
              <span className="absolute bottom-3 left-0 h-12 w-px bg-white/60" />
              <span className="absolute bottom-14 left-0 w-max -translate-x-1/2 rounded-full bg-white px-3 py-1 text-sm font-normal text-black lg:hidden">ISS, {iss.data.altitude.toFixed(0)} km up</span>
              <div className="absolute bottom-[3.75rem] left-0 hidden w-max lg:flex -translate-x-8 items-center gap-3 rounded-2xl bg-white py-2 pl-2 pr-4 shadow-xl shadow-black/50">
                <span className="grid size-10 place-items-center rounded-xl bg-black text-ember"><Satellite size={20} aria-hidden /></span>
                <span>
                  <span className="block font-normal leading-tight text-black">International Space Station</span>
                  <span className="block text-sm font-normal text-neutral-600">
                    {iss.data.visibility === "daylight" ? "In sunlight" : "In Earth's shadow"}, {iss.data.altitude.toFixed(0)} km up
                  </span>
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      </div>

      {!ride && <>
      <div className="pointer-events-none absolute left-5 top-3 lg:left-8 lg:top-32">
        <h1 className="sr-only font-light text-white lg:not-sr-only lg:text-4xl xl:text-5xl">{title}</h1>
        <p className="hidden text-neutral-400 lg:mt-1.5 lg:block">{intro}</p>
        <div className="mt-3"><SignalPill feed={satellites.stale || satellites.failed ? satellites : iss} /></div>
      </div>

      <div role="group" aria-label="Globe layers" className="absolute left-5 top-1/2 hidden -translate-y-1/2 flex-col gap-1 rounded-full border border-white/10 bg-neutral-800/70 p-1.5 backdrop-blur-md lg:left-8 lg:top-[56%] lg:flex">
        <RailButton on={layers.iss} label="ISS Track" onClick={() => toggle("iss")}><Satellite size={18} /></RailButton>
        <RailButton on={layers.pads} label="Launchpads" onClick={() => toggle("pads")}><MapPin size={18} /></RailButton>
        <RailButton on={layers.swarm} label={`Sat Swarm (${satellites.data?.satellites.length ?? "--"})`} onClick={() => toggle("swarm")}><SatelliteDish size={18} /></RailButton>
        <RailButton on={layers.daylight} label="Day and Night" onClick={() => toggle("daylight")}><SunMoon size={18} /></RailButton>
        <span className="mx-auto my-1 h-px w-6 bg-white/15" aria-hidden />
        <RailButton
          on={ride}
          label="Ride with the ISS"
          onClick={startRide}
        >
          <Video size={18} />
        </RailButton>
        <RailButton on={autoRotate} label="Auto-Rotate" onClick={() => setRotateChoice(!autoRotate)}><Rotate3d size={18} /></RailButton>
        <RailButton
          label="Reset Camera"
          onClick={reset}
        >
          <Crosshair size={18} />
        </RailButton>
      </div>

      {layers.swarm && !ride && (
        <div className="pointer-events-none absolute bottom-6 left-8 hidden max-w-44 text-xs text-neutral-300 xl:block">
          <ul className="space-y-1">
            {LEGEND.map(([name, color]) => (
              <li key={name} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                {name}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-neutral-400">Orbits above 2,000 km are drawn closer in</p>
        </div>
      )}

      <PhoneControls
        items={[
          ["ISS track", layers.iss, () => toggle("iss")],
          ["Launchpads", layers.pads, () => toggle("pads")],
          ["Satellites", layers.swarm, () => toggle("swarm")],
          ["Day and night", layers.daylight, () => toggle("daylight")],
          ["Auto-rotate", autoRotate, () => setRotateChoice(!autoRotate)],
        ]}
        onReset={reset}
        onRide={startRide}
      />

      <div className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 lg:flex items-center gap-8">
        <button type="button" className="round-btn" aria-label="Zoom out" onClick={() => setZoom((z) => z - 1)}><Minus size={18} /></button>
        <Compass course={course} />
        <button type="button" className="round-btn" aria-label="Zoom in" onClick={() => setZoom((z) => z + 1)}><Plus size={18} /></button>
      </div>

      </>}

      {ride && satrec && <RideView satrec={satrec} now={now} speed={rideSpeed} onSpeed={setRideSpeed} onLeave={leaveRide} />}
      {!ride && satellite && !selectedSite && <SatelliteCard key={satellite.line1} satellite={satellite} onClose={() => setSatellite(null)} />}

      {selectedSite && !ride && (
        <div className="card sheet z-30 lg:w-80 overflow-y-auto p-4 shadow-2xl shadow-black backdrop-blur-xl">
          <div className="mb-3 flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="leading-snug text-white">{selectedSite.name}</h2>
              <p className="text-xs text-neutral-400">{lat(selectedSite.lat)} {lng(selectedSite.lng)}</p>
            </div>
            <button type="button" onClick={() => onSelectSite(null)} aria-label="Close launch card" className="text-neutral-400 hover:text-white">
              <X size={18} />
            </button>
          </div>
          {next ? (
            <>
              <LaunchDetails launch={next} now={now} />
              {selectedSite.launches.length > 1 && (
                <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-sm">
                  {selectedSite.launches.slice(1).map((l) => (
                    <li key={l.id} className="flex justify-between gap-3">
                      <span className="truncate text-neutral-200">{l.name}</span>
                      <span className="shrink-0 text-neutral-400">{launchClock(l, now)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-neutral-400">No launch from this site in the next 15 on the schedule.</p>
          )}
        </div>
      )}
    </section>
  );
}

/** Touch has no hover labels, so phones get named switches instead of the icon rail. */
function PhoneControls({ items, onReset, onRide }: { items: [string, boolean, () => void][]; onReset: () => void; onRide: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button type="button" className="round-btn absolute right-4 top-2 z-10" aria-expanded={open} aria-label="Globe options" onClick={() => setOpen((v) => !v)}>
        {open ? <X size={18} /> : <SlidersHorizontal size={18} />}
      </button>
      {open && (
        <div className="absolute right-4 top-16 z-20 w-60 rounded-3xl border border-white/10 bg-neutral-900 p-2 shadow-2xl shadow-black">
          {items.map(([name, on, toggle]) => (
            <button key={name} type="button" role="switch" aria-checked={on} onClick={toggle} className="flex h-11 w-full items-center justify-between rounded-2xl px-3 text-neutral-100 active:bg-white/10">
              {name}
              <span className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${on ? "justify-end bg-white" : "bg-neutral-600"}`} aria-hidden>
                <span className={`size-5 rounded-full ${on ? "bg-black" : "bg-neutral-300"}`} />
              </span>
            </button>
          ))}
          <button type="button" onClick={() => { onReset(); setOpen(false); }} className="h-11 w-full rounded-2xl px-3 text-left text-neutral-100 active:bg-white/10">Reset view</button>
        </div>
      )}
      <button type="button" onClick={onRide} className="absolute bottom-3 right-4 flex h-11 items-center gap-2 rounded-full bg-white px-4 text-black active:bg-neutral-300">
        <Video size={17} aria-hidden />Ride with the ISS
      </button>
    </div>
  );
}

/** NASA's two continuous station streams on YouTube. */
const STREAMS = { earth: "1NnJYU17ulc", station: "-7rurBIgjgw" };

function RideView({ satrec, now, speed, onSpeed, onLeave }: {
  satrec: NonNullable<ReturnType<typeof toSatrec>>;
  now: number;
  speed: number;
  onSpeed: (speed: number) => void;
  onLeave: () => void;
}) {
  const [stream, setStream] = useState<keyof typeof STREAMS>("earth");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onLeave();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onLeave]);

  const at = now ? locate(satrec, new Date(now)) : null;
  const kmh = now ? speedKmh(satrec, new Date(now)) : null;
  const light = now ? nextLightChange(satrec, now) : null;
  const facts = [
    ["Speed", kmh ? `${int(kmh)} km/h` : "--"],
    ["Height", at ? `${int(at.km)} km` : "--"],
    ["Position", at ? `${lat(at.lat, 0)} ${lng(at.lng, 0)}` : "--"],
    [light?.sunrise ? "Next sunrise" : "Next sunset", light ? `${Math.max(1, Math.round((light.time - now) / 60_000))} min` : "--"],
  ];
  return (
    <div className="absolute inset-0 flex select-none flex-col justify-between gap-4 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] lg:gap-5 lg:p-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-light text-white lg:text-5xl">Riding with the ISS</h1>
          <p className="mt-1 text-sm text-neutral-300 lg:mt-1.5 lg:text-base">{speed > 1 ? `Globe running ${speed} times faster than real life. The numbers below are live.` : "Globe in real time"}</p>
        </div>
        <button type="button" onClick={onLeave} className="shrink-0 rounded-full bg-white px-5 py-2.5 text-black hover:bg-neutral-200">Leave ride</button>
      </header>

      <div className="mt-auto flex flex-col gap-3 pt-[24svh] lg:mt-0 lg:pt-0 lg:absolute lg:right-8 lg:top-1/2 lg:w-[40%] lg:-translate-y-1/2">
        <iframe
          key={stream}
          src={`https://www.youtube-nocookie.com/embed/${STREAMS[stream]}?autoplay=1&mute=1`}
          title={stream === "earth" ? "Live view of Earth from the station" : "Live video from the station"}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          className="aspect-video max-h-[26svh] w-full rounded-3xl bg-neutral-900 lg:max-h-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Live camera" value={stream} onChange={setStream} options={[{ value: "earth", label: "Earth camera" }, { value: "station", label: "Station camera" }]} />
          <a href="https://www.nasa.gov/live/" target="_blank" rel="noopener noreferrer" className="text-sm text-neutral-300 underline decoration-white/30 underline-offset-4 hover:text-white"><span className="hidden sm:inline">No picture? </span>Open NASA live</a>
        </div>
      </div>

      <footer className="flex flex-wrap items-end gap-x-10 gap-y-3">
        <dl className="grid w-full grid-cols-4 gap-x-2 sm:flex sm:w-auto sm:gap-x-10">
          {facts.map(([k, v]) => (
            <div key={k}><dt className="text-xs text-neutral-300 lg:text-sm">{k}</dt><dd className="whitespace-nowrap text-sm tabular-nums text-white sm:text-xl lg:text-2xl">{v}</dd></div>
          ))}
        </dl>
        <Segmented label="Globe speed" value={String(speed)} onChange={(v) => onSpeed(Number(v))} options={[{ value: "1", label: "Real time" }, { value: "60", label: "60× faster" }]} />
      </footer>
    </div>
  );
}

/** Direction the station is travelling over the ground right now. */
function Compass({ course }: { course: number | null }) {
  return (
    <div className="relative size-24" role="img" aria-label={course === null ? "ISS heading unavailable" : `ISS heading ${Math.round(course)} degrees`}>
      <svg viewBox="0 0 100 100" className="size-full">
        <circle cx={50} cy={50} r={48} fill="rgb(38 38 38 / 0.85)" stroke="rgb(255 255 255 / 0.15)" />
        {course !== null && (
          <g transform={`rotate(${course.toFixed(1)} 50 50)`}>
            <path d="M50 50L31 6A48 48 0 0 1 69 6Z" fill="#86EF6B" opacity={0.55} />
            <path d="M50 21l4 8h-8z" fill="#fff" />
          </g>
        )}
        <circle cx={50} cy={50} r={17} fill="#171717" stroke="rgb(255 255 255 / 0.2)" />
        {([["N", 50, 13], ["E", 89, 53.5], ["S", 50, 94], ["W", 11, 53.5]] as const).map(([c, x, y]) => (
          <text key={c} x={x} y={y} textAnchor="middle" fontSize={9} fill="#fff">{c}</text>
        ))}
        <text x={50} y={54} textAnchor="middle" fontSize={11} fill="#fff">{course === null ? "--" : `${Math.round(course)}°`}</text>
      </svg>
    </div>
  );
}
