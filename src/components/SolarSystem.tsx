"use client";

import { ChevronLeft, ChevronRight, Eye, EyeOff, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { int } from "@/lib/format";
import { BODIES, distances, type BodyId } from "@/lib/solarBodies";
import type { SolarScene } from "@/lib/solarScene";
import { Segmented } from "./ui";

const AU_KM = 149_597_870.7;
const LIGHT_MINUTES_PER_AU = 8.3167464;
const SPEEDS = [
  { value: "1", label: "Real time" },
  { value: "86400", label: "1 day a second" },
  { value: "2592000", label: "1 month a second" },
];

export default function SolarSystem({ title, intro }: { title: string; intro: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<SolarScene | null>(null);
  const [selected, setSelected] = useState<BodyId | null>(null);
  const [speed, setSpeed] = useState("1");
  const [guides, setGuides] = useState(true);
  const [time, setTime] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "partial" | "failed">("loading");

  const choose = useCallback((id: BodyId | null) => {
    setSelected(id);
    scene.current?.select(id);
  }, []);

  useEffect(() => {
    let live = true;
    import("@/lib/solarScene")
      .then(({ createSolarScene }) => {
        if (!live || !host.current) return;
        scene.current = createSolarScene(host.current, {
          onSelect: choose,
          onTick: setTime,
          onLoaded: () => live && setStatus((s) => (s === "loading" ? "ready" : s)),
          onProblem: () => live && setStatus("partial"),
        });
      })
      .catch(() => live && setStatus("failed"));
    return () => {
      live = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [choose]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && choose(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected, choose]);

  const toggleGuides = () => {
    setGuides(!guides);
    scene.current?.setGuides(!guides);
  };

  const index = BODIES.findIndex((b) => b.id === selected);
  const step = (by: number) => choose(BODIES[(index + by + BODIES.length) % BODIES.length].id);

  return (
    <main className="relative min-h-[34rem] flex-1 overflow-hidden lg:-mt-20 lg:min-h-0">
      <div ref={host} className="absolute inset-0" role="img" aria-label="Interactive solar system. Use the planet buttons below to visit each one." />

      <div className={selected ? "sr-only" : "pointer-events-none absolute left-5 top-5 lg:left-8 lg:top-28"}>
        <h1 className="text-4xl font-light text-white xl:text-5xl">{title}</h1>
        <p className="mt-1.5 text-neutral-300"><span className="pointer-coarse:hidden">{intro}</span><span className="hidden pointer-coarse:inline">Drag to look around, pinch to zoom, tap a planet</span></p>
        <p role="status" className="mt-2 text-sm text-neutral-400">
          {status === "loading" && "Loading planet maps"}
          {status === "partial" && "Some planet maps did not load, so those planets are shown in plain colour."}
          {status === "failed" && "This view needs WebGL. Turn on hardware acceleration in your browser and reload."}
        </p>
      </div>

      {selected && <BodyPanel key={selected} id={selected} time={time} onStep={step} onClose={() => choose(null)} />}

      <div className={`pointer-events-none absolute inset-x-5 bottom-4 flex-wrap ${selected ? "hidden lg:flex" : "flex"} items-end justify-between gap-x-6 gap-y-3 lg:inset-x-8 lg:bottom-6 [&>*]:pointer-events-auto`}>
        <div className="[@media(max-height:740px)]:hidden lg:!block">
          <p className="mb-2 text-lg tabular-nums text-white">
            {time ? new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""}
          </p>
          <Segmented
            label="Speed of time"
            value={speed}
            onChange={(v) => {
              setSpeed(v);
              scene.current?.setSpeed(Number(v));
            }}
            options={SPEEDS}
          />
        </div>
        <div className="flex w-full items-center gap-2.5 lg:w-auto">
          <nav aria-label="Planets" className="w-full rounded-3xl border border-white/10 bg-neutral-900/80 lg:rounded-full">
            <ul className="grid grid-cols-5 p-1 lg:flex">
              {BODIES.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    aria-pressed={selected === b.id}
                    onClick={() => choose(selected === b.id ? null : b.id)}
                    className={`flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-sm lg:flex-row lg:gap-2 lg:rounded-full lg:px-3 lg:py-1.5 transition-colors ${selected === b.id ? "bg-white font-normal text-black" : "text-neutral-200 hover:text-white"}`}
                  >
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: b.color }} aria-hidden />
                    {b.id}
                  </button>
                </li>
              ))}
              <li className="lg:hidden">
                <button type="button" aria-pressed={guides} onClick={toggleGuides} className="flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-2 text-sm text-neutral-200">
                  {guides ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}Orbits
                </button>
              </li>
            </ul>
          </nav>
          <button
            type="button"
            className="round-btn hidden shrink-0 lg:grid"
            aria-pressed={guides}
            aria-label={guides ? "Hide orbits and names" : "Show orbits and names"}
            title={guides ? "Hide orbits and names" : "Show orbits and names"}
            onClick={toggleGuides}
          >
            {guides ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        </div>
        <p className="w-full text-xs text-neutral-400">
          <span className="hidden lg:inline">Positions, tilts and moons are real for the date shown. Sizes and distances are squeezed to fit, and the asteroid belt is an impression. </span>
          <span className="lg:hidden">Real positions, not to scale. </span>
          Maps:{" "}
          <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">Solar System Scope</a>,{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">CC BY 4.0</a>
        </p>
      </div>
    </main>
  );
}

const lightTime = (au: number) => {
  const m = au * LIGHT_MINUTES_PER_AU;
  return m < 60 ? `${m.toFixed(1)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
};
const million = (au: number) => `${int((au * AU_KM) / 1e6)} million km`;

function BodyPanel({ id, time, onStep, onClose }: { id: BodyId; time: number; onStep: (by: number) => void; onClose: () => void }) {
  const body = BODIES.find((b) => b.id === id)!;
  const { sun, earth } = distances(id, new Date(time));
  const live: [string, string][] = [
    ...(sun === null ? [] : [["From the Sun", million(sun)] as [string, string]]),
    ...(earth === null ? [["Sunlight takes", lightTime(sun ?? 1)] as [string, string]] : [["From Earth", million(earth)], ["Light takes", lightTime(earth)]] as [string, string][]),
  ];
  return (
    <aside aria-label={id} className="card absolute inset-x-3 bottom-3 z-10 max-h-[52%] overflow-y-auto p-5 shadow-2xl shadow-black lg:inset-x-auto lg:bottom-auto lg:right-8 lg:top-28 lg:max-h-[calc(100%-17rem)] lg:w-96 lg:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-4xl font-light text-white">{id === "Sun" ? "The Sun" : id}</h2>
          <p className="mt-1 text-neutral-300">{body.tagline}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Back to the whole solar system" className="text-neutral-400 hover:text-white"><X size={20} /></button>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
        {[...body.facts, ...live].map(([k, v]) => (
          <div key={k}><dt className="text-sm text-neutral-400">{k}</dt><dd className="text-lg leading-snug tabular-nums text-white">{v}</dd></div>
        ))}
      </dl>
      <p className="mt-5 leading-relaxed text-neutral-200">{body.story}</p>
      <div className="mt-5 flex justify-between">
        <button type="button" className="round-btn" aria-label="Previous" onClick={() => onStep(-1)}><ChevronLeft size={18} /></button>
        <button type="button" className="round-btn" aria-label="Next" onClick={() => onStep(1)}><ChevronRight size={18} /></button>
      </div>
    </aside>
  );
}
