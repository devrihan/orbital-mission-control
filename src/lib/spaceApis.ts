/**
 * Client-side service layer for every live feed on the dashboard.
 *
 * Browser-direct: Spaceflight News, Where-the-ISS-at, NOAA Kp (all keyless + CORS).
 * Via /api/*: anything that is rate limited, needs the NASA key, lacks CORS or needs reshaping.
 */
import type { MarsRover } from "./mars";
import type { Place } from "./sky";

/* ------------------------------------------------------------------ types */

/** Envelope returned by our own /api routes and by fetchWithCache. */
export interface Fetched<T> {
  data: T;
  /** True when upstream failed and this is the last good (or a fallback) copy. */
  stale: boolean;
  /** Epoch ms at which the data was obtained from upstream. */
  fetchedAt: number;
  /** Set when a secondary source was used. */
  note?: string;
}

export interface IssPosition {
  latitude: number;
  longitude: number;
  altitude: number;
  velocity: number;
  visibility: string;
  timestamp: number;
}

export type SatGroup = "Starlink" | "GPS" | "Earth observation" | "Notable";
export interface SatelliteTle {
  name: string;
  group: SatGroup;
  line1: string;
  line2: string;
}
export interface SatelliteSet {
  iss: SatelliteTle | null;
  satellites: SatelliteTle[];
}

export interface SatelliteRecord {
  owner: string;
  launchDate: string;
  launchSite: string;
  designator: string;
  period: number | null;
  inclination: number | null;
  apogee: number | null;
  perigee: number | null;
}

export interface VoyagerTrack {
  name: "Voyager 1" | "Voyager 2";
  points: { time: number; au: number }[];
}

export interface Astronaut {
  name: string;
  agency: string;
  nationality: string;
  craft: string;
  station: string | null;
  image: string | null;
}

export interface Launch {
  id: string;
  name: string;
  net: string;
  /** Launch Library precision, e.g. "Second", "Day", "Month". */
  precision: string;
  status: string;
  statusAbbrev: string;
  provider: string;
  /** Provider + mission partner abbreviations, used for the highlight badge. */
  agencies: string[];
  rocket: string;
  mission: string | null;
  orbit: string | null;
  pad: string;
  location: string;
  latitude: number;
  longitude: number;
  image: string | null;
}

export interface Asteroid {
  id: string;
  name: string;
  url: string;
  hazardous: boolean;
  diameterMin: number;
  diameterMax: number;
  velocityKps: number;
  missLunar: number;
  missKm: number;
  approach: number;
}

export interface Apod {
  title: string;
  date: string;
  explanation: string;
  mediaType: "image" | "video" | "other";
  url: string;
  hdurl: string | null;
  credit: string | null;
}

export interface MarsPhoto {
  id: string;
  sol: number;
  camera: string;
  earthDate: string;
  thumb: string;
  full: string;
}
export interface MarsFeed {
  rover: MarsRover;
  photos: MarsPhoto[];
  position: { latitude: number; longitude: number; sol: number } | null;
}

export interface KpReading {
  time: number;
  kp: number;
}
export interface WindReading {
  time: number;
  speed: number;
  density: number | null;
}

export type NewsKind = "article" | "blog" | "report";
export type NewsTab = "all" | NewsKind;
export interface NewsItem {
  id: string;
  kind: NewsKind;
  title: string;
  url: string;
  image: string | null;
  site: string;
  summary: string;
  published: number;
}

/* ------------------------------------------------------------------ cache */

const PREFIX = "omc:v1:";
const memory = new Map<string, Fetched<unknown>>();
const inflight = new Map<string, Promise<Fetched<unknown>>>();

function readCache<T>(key: string): Fetched<T> | null {
  const hit = memory.get(key);
  if (hit) return hit as Fetched<T>;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as Fetched<T>;
    memory.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, entry: Fetched<T>) {
  memory.set(key, entry);
  const raw = JSON.stringify(entry);
  try {
    localStorage.setItem(PREFIX + key, raw);
  } catch {
    // Quota exceeded or storage blocked: drop our own entries and try once more.
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIX))
        .forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(PREFIX + key, raw);
    } catch {
      /* the in-memory copy still works */
    }
  }
}

/**
 * Return the cached copy while it is younger than `ttlMinutes`, otherwise call
 * `fetcher`. If the fetch fails the last good copy is returned with `stale: true`;
 * it only throws when there is nothing cached at all.
 */
export async function fetchWithCache<T>(
  cacheKey: string,
  fetcher: () => Promise<Fetched<T>>,
  ttlMinutes: number,
): Promise<Fetched<T>> {
  const cached = readCache<T>(cacheKey);
  const age = cached ? Date.now() - cached.fetchedAt : Infinity;
  // Degraded copies are never treated as fresh, so recovery is quick.
  if (cached && !cached.stale && age < ttlMinutes * 60_000) return cached;

  const running = inflight.get(cacheKey);
  if (running) return running as Promise<Fetched<T>>;

  const request = fetcher()
    .then((fresh) => {
      writeCache(cacheKey, fresh);
      return fresh;
    })
    .catch((error: unknown) => {
      if (cached) return { ...cached, stale: true };
      throw error;
    })
    .finally(() => inflight.delete(cacheKey));
  inflight.set(cacheKey, request);
  return request;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(`Feed responded ${res.status}`);
  return (await res.json()) as T;
}

const live = <T,>(data: T): Fetched<T> => ({ data, stale: false, fetchedAt: Date.now() });

/* ------------------------------------------------------- our /api proxies */

export const getSatellites = () => getJson<Fetched<SatelliteSet>>("/api/satellites");
export const getAstronauts = () => getJson<Fetched<Astronaut[]>>("/api/astros");
export const getLaunches = () => getJson<Fetched<Launch[]>>("/api/launches");
export const getAsteroids = () => getJson<Fetched<Asteroid[]>>("/api/asteroids");
export const getApod = () => getJson<Fetched<Apod>>("/api/apod");
export const getSolarWind = () => getJson<Fetched<WindReading[]>>("/api/solar-wind");
export const getSatelliteRecord = (id: number) =>
  getJson<Fetched<SatelliteRecord>>(`/api/satellite?id=${id}`);
export const getVoyagers = () => getJson<Fetched<VoyagerTrack[]>>("/api/voyagers");
export const getMarsPhotos = (rover: MarsRover, camera: string) =>
  getJson<Fetched<MarsFeed>>(`/api/mars?rover=${rover}&camera=${encodeURIComponent(camera)}`);

/* --------------------------------------------------------- browser-direct */

export async function getIssPosition(): Promise<Fetched<IssPosition>> {
  return live(await getJson<IssPosition>("https://api.wheretheiss.at/v1/satellites/25544"));
}

interface RawPlace {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  admin1?: string;
  country?: string;
}

export async function searchPlaces(name: string): Promise<(Place & { id: number; region: string })[]> {
  const { results = [] } = await getJson<{ results?: RawPlace[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=en&format=json`,
  );
  return results.map((r) => ({
    id: r.id,
    name: r.name,
    region: [r.admin1, r.country].filter(Boolean).join(", "),
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone ?? "UTC",
  }));
}

type RawKp = { time_tag: string; Kp?: number; kp?: number } | string[];

/** NOAA has served this product both as header+rows arrays and as objects; accept either. */
export function parseKp(rows: RawKp[]): KpReading[] {
  return rows
    .map((r) =>
      Array.isArray(r)
        ? { tag: r[0], kp: Number.parseFloat(r[1]) }
        : { tag: r.time_tag, kp: Number(r.Kp ?? r.kp) },
    )
    .map(({ tag, kp }) => ({ time: Date.parse(tag.replace(" ", "T").replace(/Z?$/, "Z")), kp }))
    .filter((r) => Number.isFinite(r.kp) && Number.isFinite(r.time));
}

export async function getKpIndex(): Promise<Fetched<KpReading[]>> {
  const rows = parseKp(
    await getJson<RawKp[]>("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"),
  );
  if (!rows.length) throw new Error("Kp feed was empty");
  return live(rows);
}

interface RawNews {
  id: number;
  title: string;
  url: string;
  image_url: string | null;
  news_site: string;
  summary: string;
  published_at: string;
}
const NEWS_SOURCES: Record<NewsKind, { path: string; limit: number }> = {
  article: { path: "articles", limit: 20 },
  blog: { path: "blogs", limit: 15 },
  report: { path: "reports", limit: 15 },
};

async function getNewsKind(kind: NewsKind, query: string): Promise<NewsItem[]> {
  const { path, limit } = NEWS_SOURCES[kind];
  const search = query ? `&search=${encodeURIComponent(query)}` : "";
  const { results } = await getJson<{ results: RawNews[] }>(
    `https://api.spaceflightnewsapi.net/v4/${path}/?limit=${limit}${search}`,
  );
  return results
    .filter((r) => /^https?:\/\//.test(r.url))
    .map((r) => ({
      id: `${kind}-${r.id}`,
      kind,
      title: r.title,
      url: r.url,
      image: r.image_url && /^https?:\/\//.test(r.image_url) ? r.image_url.replace(/^http:/, "https:") : null,
      site: r.news_site,
      summary: r.summary,
      published: Date.parse(r.published_at),
    }));
}

export async function getNews(tab: NewsTab, query: string): Promise<Fetched<NewsItem[]>> {
  const kinds: NewsKind[] = tab === "all" ? ["article", "blog", "report"] : [tab];
  const settled = await Promise.allSettled(kinds.map((k) => getNewsKind(k, query)));
  const ok = settled.filter((s) => s.status === "fulfilled");
  if (!ok.length) throw new Error("News wire unavailable");
  const items = ok.flatMap((s) => s.value).sort((a, b) => b.published - a.published);
  return {
    ...live(items),
    stale: ok.length < kinds.length,
    note: ok.length < kinds.length ? "Some news sources are not responding" : undefined,
  };
}
