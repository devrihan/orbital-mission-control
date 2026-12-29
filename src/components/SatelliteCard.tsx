"use client";

import { X } from "lucide-react";
import { alpha5ToNumber } from "satellite.js";
import { useMemo } from "react";
import { useFeed } from "@/hooks/useFeed";
import { useNow } from "@/hooks/useNow";
import { int, lat, lng } from "@/lib/format";
import { locate, speedKmh, toSatrec } from "@/lib/orbit";
import { getSatelliteRecord, type SatelliteTle } from "@/lib/spaceApis";
import { SignalPill } from "./ui";

const OWNERS: Record<string, string> = {
  US: "United States", PRC: "China", CIS: "Russia (or the Soviet Union)", FR: "France", ESA: "European Space Agency",
  IND: "India", JPN: "Japan", UK: "United Kingdom", GER: "Germany", CA: "Canada", IT: "Italy", BRAZ: "Brazil",
  CHBZ: "China and Brazil", ARGN: "Argentina", ISRA: "Israel", SKOR: "South Korea", SPN: "Spain", TURK: "Türkiye",
  THAI: "Thailand", UAE: "United Arab Emirates", EUME: "EUMETSAT", SING: "Singapore", VTNM: "Vietnam", FRIT: "France and Italy",
  KAZ: "Kazakhstan", EGYP: "Egypt", ALG: "Algeria", NIG: "Nigeria", SWED: "Sweden", FIN: "Finland", TWN: "Taiwan", ROC: "Taiwan",
};
const SITES: Record<string, string> = {
  AFETR: "Cape Canaveral, Florida", AFWTR: "Vandenberg, California", TYMSC: "Baikonur, Kazakhstan", PKMTR: "Plesetsk, Russia",
  FRGUI: "Kourou, French Guiana", SRILR: "Sriharikota, India", TAISC: "Taiyuan, China", JSC: "Jiuquan, China", XICLF: "Xichang, China",
  WSC: "Wenchang, China", TANSC: "Tanegashima, Japan", KSCUT: "Uchinoura, Japan", RLLB: "Mahia, New Zealand", VOSTO: "Vostochny, Russia",
  SVOBO: "Svobodny, Russia", WLPIS: "Wallops Island, Virginia", KWAJ: "Kwajalein, Marshall Islands", DLS: "Dombarovsky, Russia",
  SEAL: "Sea Launch platform", KYMSC: "Kapustin Yar, Russia",
};

const ABOUT: Record<SatelliteTle["group"], string> = {
  Starlink: "One of thousands of SpaceX satellites that beam internet to dishes on the ground. They fly low so the signal delay is short, and work as a relay team because each is only in view for a few minutes.",
  GPS: "Part of the fleet behind the blue dot on your map. Your phone listens to at least four of these at once and works out where it is from tiny differences in arrival time.",
  "Earth observation": "Watches the planet below: crops, forests, oceans, storms or cities. Most fly pole to pole so the whole Earth turns past beneath them.",
  Notable: "On the list of the brightest objects in the sky, so it can often be seen without a telescope shortly after sunset or before sunrise.",
};

export default function SatelliteCard({ satellite, onClose }: { satellite: SatelliteTle; onClose: () => void }) {
  const now = useNow();
  const id = alpha5ToNumber(satellite.line1.slice(2, 7));
  const feed = useFeed(`satcat-${id}`, () => getSatelliteRecord(id), { ttlMinutes: 43_200, pollSeconds: 3600 });
  const satrec = useMemo(() => toSatrec(satellite), [satellite]);
  const at = satrec && now ? locate(satrec, new Date(now)) : null;
  const speed = satrec && now ? speedKmh(satrec, new Date(now)) : null;
  const minutes = satrec ? (2 * Math.PI) / satrec.no : null;
  const r = feed.data;
  const launched = r?.launchDate ? new Date(r.launchDate) : null;

  const facts: [string, string][] = [
    ["Speed", speed ? `${int(speed)} km/h` : "--"],
    ["Altitude", at ? `${int(at.km)} km` : "--"],
    ["Above", at ? `${lat(at.lat, 1)} ${lng(at.lng, 1)}` : "--"],
    ["One orbit", minutes ? (minutes > 120 ? `${(minutes / 60).toFixed(1)} hours` : `${Math.round(minutes)} minutes`) : "--"],
  ];
  return (
    <div className="card sheet z-30 lg:w-80 overflow-y-auto p-5 shadow-2xl shadow-black backdrop-blur-xl">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-snug text-white">{satellite.name}</h2>
          <p className="text-sm text-neutral-300">{satellite.group}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close satellite card" className="text-neutral-400 hover:text-white"><X size={18} /></button>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5">
        {facts.map(([k, v]) => <div key={k}><dt className="text-sm text-neutral-400">{k}</dt><dd className="text-white">{v}</dd></div>)}
      </dl>
      <dl className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm">
        {r ? (
          <>
            <div><dt className="text-neutral-400">Belongs to</dt><dd className="text-neutral-100">{OWNERS[r.owner] ?? r.owner}</dd></div>
            {launched && <div><dt className="text-neutral-400">Launched</dt><dd className="text-neutral-100">{launched.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}{now ? `, ${flown(now - launched.getTime())}` : ""}</dd></div>}
            <div><dt className="text-neutral-400">From</dt><dd className="text-neutral-100">{SITES[r.launchSite] ?? r.launchSite}</dd></div>
          </>
        ) : (
          <p className="text-neutral-300">{feed.failed ? "The satellite catalogue is not responding, so launch details are missing." : "Looking up its launch record"}</p>
        )}
        <SignalPill feed={{ ...feed, failed: false }} />
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-neutral-300">{ABOUT[satellite.group]}</p>
    </div>
  );
}

const flown = (ms: number) => {
  const years = ms / 31_557_600_000;
  return years >= 1 ? `${Math.floor(years)} year${years >= 2 ? "s" : ""} ago` : `${Math.max(1, Math.round(years * 12))} months ago`;
};
