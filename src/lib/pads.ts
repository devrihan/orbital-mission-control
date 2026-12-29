import type { Launch } from "./spaceApis";

export interface PadSite {
  id: string;
  name: string;
  lat: number;
  lng: number;
  launches: Launch[];
}

/** Always shown, even when nothing is on the manifest from there. */
const KEY_SITES = [
  { id: "sriharikota", name: "Satish Dhawan Space Centre, Sriharikota", lat: 13.72, lng: 80.23 },
  { id: "ksc", name: "Kennedy Space Center / Cape Canaveral, Florida", lat: 28.573, lng: -80.649 },
  { id: "starbase", name: "Starbase, Boca Chica, Texas", lat: 25.997, lng: -97.155 },
  { id: "kourou", name: "Guiana Space Centre, Kourou", lat: 5.236, lng: -52.769 },
];

/** Group launches into sites; pads within ~0.6 degrees belong to the same spaceport. */
export function padSites(launches: Launch[]): PadSite[] {
  const sites: PadSite[] = KEY_SITES.map((s) => ({ ...s, launches: [] }));
  for (const l of launches) {
    if (!Number.isFinite(l.latitude) || !Number.isFinite(l.longitude)) continue;
    let site = sites.find(
      (s) => Math.abs(s.lat - l.latitude) < 0.6 && Math.abs(s.lng - l.longitude) < 0.6,
    );
    if (!site) {
      site = {
        id: `${l.latitude.toFixed(1)},${l.longitude.toFixed(1)}`,
        name: l.location,
        lat: l.latitude,
        lng: l.longitude,
        launches: [],
      };
      sites.push(site);
    }
    site.launches.push(l);
  }
  return sites;
}
