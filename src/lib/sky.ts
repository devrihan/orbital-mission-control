import {
  Body,
  Equator,
  Horizon,
  Illumination,
  MoonPhase,
  Observer,
  SearchAltitude,
  SearchMoonPhase,
  SearchRiseSet,
  SearchSunLongitude,
} from "astronomy-engine";
import {
  ecfToLookAngles,
  eciToEcf,
  gstime,
  jday,
  propagate,
  shadowFraction,
  sunPos,
  type SatRec,
} from "satellite.js";

export interface Place {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

const RAD = Math.PI / 180;
const observerFor = (p: Place) => new Observer(p.latitude, p.longitude, 0);

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const direction = (azimuth: number) => COMPASS[Math.round(azimuth / 45) % 8];

export function altAz(body: Body, date: Date, place: Place) {
  const o = observerFor(place);
  const eq = Equator(body, date, o, true, true);
  const h = Horizon(date, o, eq.ra, eq.dec, "normal");
  return { altitude: h.altitude, azimuth: h.azimuth };
}

export const clock = (time: number | Date, place: Place) =>
  new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: place.timezone });
export const dayName = (time: number | Date, place: Place) =>
  new Date(time).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: place.timezone });

/* ------------------------------------------------------------- ISS passes */

export interface Pass {
  start: number;
  end: number;
  peak: number;
  maxAltitude: number;
  from: string;
  peakDirection: string;
  to: string;
  /** Astronomical magnitude at its brightest; lower is brighter. */
  magnitude: number;
}

/**
 * Passes you can actually see: station above 10 degrees and sunlit while the
 * observer's sky is dark (Sun 6 degrees or more below the horizon).
 */
export function visiblePasses(satrec: SatRec, place: Place, from: number, days = 10): Pass[] {
  const site = { latitude: place.latitude * RAD, longitude: place.longitude * RAD, height: 0 };
  const passes: Pass[] = [];
  let seen: { time: number; el: number; az: number; mag: number }[] = [];

  const close = () => {
    if (seen.length >= 4) {
      const top = seen.reduce((a, b) => (b.el > a.el ? b : a));
      passes.push({
        start: seen[0].time,
        end: seen[seen.length - 1].time,
        peak: top.time,
        maxAltitude: top.el,
        from: direction(seen[0].az),
        peakDirection: direction(top.az),
        to: direction(seen[seen.length - 1].az),
        magnitude: Math.min(...seen.map((s) => s.mag)),
      });
    }
    seen = [];
  };

  const end = from + days * 86_400_000;
  let time = from;
  while (time < end) {
    const date = new Date(time);
    const pv = propagate(satrec, date);
    if (!pv) break;
    const gmst = gstime(date);
    const look = ecfToLookAngles(site, eciToEcf(pv.position, gmst));
    const el = look.elevation / RAD;
    if (el < 10) {
      close();
      // Far below the horizon it cannot rise for minutes, so stride ahead.
      time += el < -20 ? 120_000 : 15_000;
      continue;
    }
    const sun = sunPos(jday(date)).rsun;
    const sunLength = Math.hypot(sun.x, sun.y, sun.z);
    const lst = gmst + site.longitude;
    const up = {
      x: Math.cos(site.latitude) * Math.cos(lst),
      y: Math.cos(site.latitude) * Math.sin(lst),
      z: Math.sin(site.latitude),
    };
    const sunAltitude = Math.asin((up.x * sun.x + up.y * sun.y + up.z * sun.z) / sunLength) / RAD;
    if (sunAltitude < -6 && shadowFraction(sun, pv.position) < 0.5) {
      // Standard magnitude -1.8 at 1,000 km and half phase, with a diffuse-sphere phase law.
      const toSite = {
        x: up.x * 6371 - pv.position.x,
        y: up.y * 6371 - pv.position.y,
        z: up.z * 6371 - pv.position.z,
      };
      const range = look.rangeSat;
      const phase = Math.acos(
        Math.max(-1, Math.min(1, (toSite.x * sun.x + toSite.y * sun.y + toSite.z * sun.z) / (range * sunLength))),
      );
      const lit = Math.max(0.02, Math.sin(phase) + (Math.PI - phase) * Math.cos(phase));
      seen.push({
        time,
        el,
        az: (look.azimuth / RAD + 360) % 360,
        mag: -1.8 + 5 * Math.log10(range / 1000) - 2.5 * Math.log10(lit),
      });
    } else {
      close();
    }
    time += 15_000;
  }
  close();
  return passes;
}

export function brightness(mag: number): string {
  if (mag < -3.2) return "Brighter than any planet but Venus";
  if (mag < -1.5) return "Brighter than every star";
  if (mag < 0.5) return "As bright as the brightest stars";
  return "Faint, but visible";
}

/* ------------------------------------------------------------------ night */

export interface Night {
  dusk: number;
  dawn: number;
}

/** The current or coming dark period, or null where the sky does not get dark. */
export function nightAt(place: Place, from: number): Night | null {
  const o = observerFor(place);
  const start = new Date(from);
  const dark = altAz(Body.Sun, start, place).altitude < -6;
  const dusk = dark ? from : SearchAltitude(Body.Sun, o, -1, start, 1, -6)?.date.getTime();
  if (dusk === undefined) return null;
  const dawn = SearchAltitude(Body.Sun, o, 1, new Date(dusk), 2, -6)?.date.getTime();
  return { dusk, dawn: dawn ?? dusk + 86_400_000 };
}

export interface MoonInfo {
  angle: number;
  name: string;
  lit: number;
  rise: number | null;
  set: number | null;
  nextNew: number;
  nextFull: number;
}

const PHASES = [
  "New Moon", "Waxing crescent", "First quarter", "Waxing gibbous",
  "Full Moon", "Waning gibbous", "Last quarter", "Waning crescent",
];

export function moonInfo(time: number, place: Place | null): MoonInfo {
  const date = new Date(time);
  const angle = MoonPhase(date);
  const o = place && observerFor(place);
  const find = (target: number) => SearchMoonPhase(target, date, 40)?.date.getTime() ?? time;
  // The four principal phases are moments, so only name them within about half a day.
  const near = Math.round(angle / 90) * 90;
  const name = Math.abs(angle - near) < 6 ? PHASES[(near / 45) % 8] : PHASES[Math.floor(angle / 90) * 2 + 1];
  return {
    angle,
    name,
    lit: Illumination(Body.Moon, date).phase_fraction,
    rise: o ? (SearchRiseSet(Body.Moon, o, 1, date, 1.1)?.date.getTime() ?? null) : null,
    set: o ? (SearchRiseSet(Body.Moon, o, -1, date, 1.1)?.date.getTime() ?? null) : null,
    nextNew: find(0),
    nextFull: find(180),
  };
}

export interface PlanetSight {
  name: string;
  best: number;
  altitude: number;
  direction: string;
  magnitude: number;
}

/** Naked-eye planets that climb above 10 degrees while it is dark. */
export function planetsTonight(night: Night, place: Place): PlanetSight[] {
  return [Body.Venus, Body.Jupiter, Body.Saturn, Body.Mars, Body.Mercury]
    .flatMap((body) => {
      let best = { time: 0, altitude: 0, azimuth: 0 };
      for (let t = night.dusk; t <= night.dawn; t += 20 * 60_000) {
        const p = altAz(body, new Date(t), place);
        if (p.altitude > best.altitude) best = { time: t, ...p };
      }
      if (best.altitude < 10) return [];
      return [{
        name: String(body),
        best: best.time,
        altitude: best.altitude,
        direction: direction(best.azimuth),
        magnitude: Illumination(body, new Date(best.time)).mag,
      }];
    })
    .sort((a, b) => a.magnitude - b.magnitude);
}

/* ---------------------------------------------------------- meteor showers */

/**
 * Annual major showers, from the International Meteor Organization's 2027
 * calendar. `sun` is the Sun's ecliptic longitude (J2000) at the peak: the
 * point in Earth's orbit where we cross the debris, which holds in any year.
 */
const SHOWERS = [
  { name: "Quadrantids", from: [12, 28], sun: 283.15, zhr: 80, ra: 230, dec: 49, parent: "asteroid 2003 EH1" },
  { name: "Lyrids", from: [4, 14], sun: 32.32, zhr: 18, ra: 271, dec: 34, parent: "Comet Thatcher" },
  { name: "Eta Aquariids", from: [4, 19], sun: 45.5, zhr: 50, ra: 338, dec: -1, parent: "Halley's Comet" },
  { name: "Southern Delta Aquariids", from: [7, 12], sun: 128, zhr: 25, ra: 340, dec: -16, parent: "Comet 96P/Machholz" },
  { name: "Perseids", from: [7, 17], sun: 140, zhr: 110, ra: 48, dec: 58, parent: "Comet Swift-Tuttle" },
  { name: "Orionids", from: [10, 2], sun: 208, zhr: 20, ra: 95, dec: 16, parent: "Halley's Comet" },
  { name: "Leonids", from: [11, 6], sun: 235.27, zhr: 15, ra: 152, dec: 22, parent: "Comet Tempel-Tuttle" },
  { name: "Geminids", from: [12, 4], sun: 262.2, zhr: 150, ra: 112, dec: 33, parent: "asteroid Phaethon" },
  { name: "Ursids", from: [12, 17], sun: 270.7, zhr: 10, ra: 217, dec: 76, parent: "Comet 8P/Tuttle" },
] as const;

export interface Shower {
  name: string;
  parent: string;
  active: boolean;
  /** Calendar days from today, at the place, to the evening of the peak. */
  days: number;
  /** Moment of the peak. */
  peak: number;
  /** Local noon before the night closest to the peak. */
  noon: number;
  /** Calendar date of that evening, as midnight UTC. */
  evening: number;
  moonLit: number;
}

export function upcomingShowers(time: number, place: Place | null): Shower[] {
  const year = new Date(time).getUTCFullYear();
  const offset = ((place?.longitude ?? 0) / 15) * 3_600_000;
  return SHOWERS.flatMap((s) =>
    [year, year + 1].flatMap((y) => {
      // astronomy-engine works in the equinox of date, which precesses 0.014 degrees a year.
      const peak = SearchSunLongitude((s.sun + 0.01396 * (y - 2000)) % 360, new Date(Date.UTC(y, 0, 1)), 367)?.date.getTime();
      if (!peak) return [];
      const start = Date.UTC(y, s.from[0] - 1, s.from[1]);
      // The Quadrantids start in one year and peak in the next.
      const from = start > peak ? Date.UTC(y - 1, s.from[0] - 1, s.from[1]) : start;
      const midnight = Math.round((peak + offset) / 86_400_000) * 86_400_000;
      return [{
        name: s.name,
        parent: s.parent,
        active: time >= from,
        days: Math.max(0, Math.round((midnight - 86_400_000 - Math.floor((time + offset) / 86_400_000) * 86_400_000) / 86_400_000)),
        peak,
        noon: midnight - 43_200_000 - offset,
        evening: midnight - 86_400_000,
        moonLit: Illumination(Body.Moon, new Date(peak)).phase_fraction,
      }];
    }),
  )
    .filter((s) => s.noon + 64_800_000 > time)
    .sort((a, b) => a.peak - b.peak)
    .slice(0, 3);
}

/** Meteors per hour to expect from a dark site at the best moment of the peak night. */
export function showerRate(name: string, noon: number, place: Place): { rate: number; best: number } | null {
  const s = SHOWERS.find((x) => x.name === name);
  const night = s && nightAt(place, noon);
  if (!s || !night) return null;
  const o = observerFor(place);
  let best = { rate: 0, best: 0 };
  for (let t = night.dusk; t <= night.dawn; t += 30 * 60_000) {
    const date = new Date(t);
    const radiant = Horizon(date, o, s.ra / 15, s.dec).altitude;
    if (radiant <= 0) continue;
    const moonUp = altAz(Body.Moon, date, place).altitude > 0;
    const glare = moonUp ? 1 - 0.75 * Illumination(Body.Moon, date).phase_fraction : 1;
    const rate = s.zhr * Math.sin(radiant * RAD) * glare;
    if (rate > best.rate) best = { rate, best: t };
  }
  return best.rate >= 1 ? best : null;
}

/* ------------------------------------------------------------ geomagnetism */

export function magneticLatitude(place: Place): number {
  const pole = { lat: 80.8 * RAD, lng: -72.8 * RAD };
  const phi = place.latitude * RAD;
  return (
    Math.asin(
      Math.sin(phi) * Math.sin(pole.lat) +
        Math.cos(phi) * Math.cos(pole.lat) * Math.cos(place.longitude * RAD - pole.lng),
    ) / RAD
  );
}
