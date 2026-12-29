import {
  degreesLat,
  degreesLong,
  eciToGeodetic,
  gstime,
  jday,
  propagate,
  shadowFraction,
  sunPos,
  twoline2satrec,
  type SatRec,
} from "satellite.js";
import type { SatelliteTle } from "./spaceApis";

/** Where a satellite is at a moment in time (SGP4), or null if it cannot be propagated. */
export function locate(satrec: SatRec, date: Date) {
  const pv = propagate(satrec, date);
  if (!pv) return null;
  const geo = eciToGeodetic(pv.position, gstime(date));
  if (!Number.isFinite(geo.height)) return null;
  return { lat: degreesLat(geo.latitude), lng: degreesLong(geo.longitude), km: geo.height };
}

export function toSatrec(tle: SatelliteTle): SatRec | null {
  try {
    const rec = twoline2satrec(tle.line1, tle.line2);
    return rec.error ? null : rec;
  } catch {
    return null;
  }
}

/** Ground-track direction in degrees clockwise from north. */
export function heading(satrec: SatRec, time: number): number | null {
  const a = locate(satrec, new Date(time));
  const b = locate(satrec, new Date(time + 10_000));
  if (!a || !b) return null;
  const rad = Math.PI / 180;
  const dl = (b.lng - a.lng) * rad;
  const y = Math.sin(dl) * Math.cos(b.lat * rad);
  const x =
    Math.cos(a.lat * rad) * Math.sin(b.lat * rad) -
    Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(dl);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** One full orbit as it hangs in space right now: a closed loop, not a ground track. */
export function orbitLoop(satrec: SatRec, time: number): { lat: number; lng: number; km: number }[] {
  const minutes = (2 * Math.PI) / satrec.no;
  const gmst = gstime(new Date(time));
  const points = [];
  for (let i = 0; i <= 180; i++) {
    const pv = propagate(satrec, new Date(time + (i / 180) * minutes * 60_000));
    if (!pv) continue;
    const geo = eciToGeodetic(pv.position, gmst);
    points.push({ lat: degreesLat(geo.latitude), lng: degreesLong(geo.longitude), km: geo.height });
  }
  return points;
}

export function speedKmh(satrec: SatRec, date: Date): number | null {
  const v = propagate(satrec, date)?.velocity;
  return v ? Math.hypot(v.x, v.y, v.z) * 3600 : null;
}

/** The point on Earth where the Sun is directly overhead. */
export function subsolar(date: Date): { lat: number; lng: number } {
  const { rsun } = sunPos(jday(date));
  const deg = 180 / Math.PI;
  const lng = (Math.atan2(rsun.y, rsun.x) - gstime(date)) * deg;
  return {
    lat: Math.asin(rsun.z / Math.hypot(rsun.x, rsun.y, rsun.z)) * deg,
    lng: ((((lng + 180) % 360) + 360) % 360) - 180,
  };
}

/** When the station next crosses into or out of Earth's shadow. */
export function nextLightChange(satrec: SatRec, time: number): { sunrise: boolean; time: number } | null {
  const dark = (t: number) => {
    const date = new Date(t);
    const pv = propagate(satrec, date);
    return pv ? shadowFraction(sunPos(jday(date)).rsun, pv.position) > 0.5 : null;
  };
  const start = dark(time);
  if (start === null) return null;
  for (let t = time + 20_000; t < time + 6_000_000; t += 20_000) {
    if (dark(t) !== start) return { sunrise: start, time: t };
  }
  return null;
}
