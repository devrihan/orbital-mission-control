import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Fetched } from "../spaceApis";

/**
 * Shared upstream cache. All visitors reuse one copy of each feed, so the
 * strict upstream limits (Launch Library: 15 req/h, CelesTrak: one download per
 * 2 h) hold no matter how many tabs are open. Entries are mirrored to the OS
 * temp dir so dev-server restarts do not burn quota either.
 *
 * This is used instead of fetch's `next.revalidate` because that is
 * stale-while-revalidate (the first visitor after a quiet night would get
 * yesterday's data marked as live) and it skips bodies over 2 MB, which rules
 * out the NOAA solar wind file.
 */
interface Entry {
  value: Fetched<unknown>;
  retryAt: number;
}
const entries = new Map<string, Entry>();
const failures = new Map<string, { message: string; retryAt: number }>();
const inflight = new Map<string, Promise<Fetched<unknown>>>();
const DIR = path.join(tmpdir(), "orbital-mission-control-cache");

const fileFor = (key: string) => path.join(DIR, `${key.replace(/[^\w-]/g, "_")}.json`);

async function readDisk(key: string): Promise<Entry | null> {
  try {
    const value = JSON.parse(await readFile(fileFor(key), "utf8")) as Fetched<unknown>;
    return typeof value.fetchedAt === "number" ? { value, retryAt: 0 } : null;
  } catch {
    return null;
  }
}

async function writeDisk(key: string, value: Fetched<unknown>) {
  try {
    await mkdir(DIR, { recursive: true });
    await writeFile(fileFor(key), JSON.stringify(value));
  } catch {
    /* read-only filesystem: memory cache only */
  }
}

export interface Loaded<T> {
  data: T;
  /** Set when a fallback source supplied the data. */
  degraded?: boolean;
  note?: string;
}

export function cached<T>(
  key: string,
  ttlMinutes: number,
  load: () => Promise<Loaded<T>>,
  /** How long to leave a failing source alone before asking again. */
  retryMinutes = 1,
): Promise<Fetched<T>> {
  const running = inflight.get(key);
  if (running) return running as Promise<Fetched<T>>;
  const job = resolve(key, ttlMinutes, load, retryMinutes).finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

async function resolve<T>(
  key: string,
  ttlMinutes: number,
  load: () => Promise<Loaded<T>>,
  retryMinutes: number,
): Promise<Fetched<T>> {
  const retryMs = retryMinutes * 60_000;
  let entry = entries.get(key) ?? null;
  if (!entry) {
    entry = await readDisk(key);
    if (entry) entries.set(key, entry);
  }
  const now = Date.now();
  if (entry) {
    const fresh = !entry.value.stale && now - entry.value.fetchedAt < ttlMinutes * 60_000;
    if (fresh || now < entry.retryAt) return entry.value as Fetched<T>;
  }
  const failed = failures.get(key);
  if (!entry && failed && now < failed.retryAt) throw new Error(failed.message);

  try {
    const { data, degraded = false, note } = await load();
    const value: Fetched<T> = { data, stale: degraded, fetchedAt: Date.now(), note };
    entries.set(key, { value, retryAt: degraded ? Date.now() + Math.max(retryMs, 5 * 60_000) : 0 });
    failures.delete(key);
    await writeDisk(key, value);
    return value;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upstream failed";
    console.warn(`[upstream] ${key}: ${message}`);
    if (entry) {
      const value = { ...entry.value, stale: true } as Fetched<T>;
      entries.set(key, { value, retryAt: Date.now() + retryMs });
      return value;
    }
    failures.set(key, { message, retryAt: Date.now() + retryMs });
    throw new Error(message);
  }
}

/** Fetch that never puts the URL (which may hold an API key) in its errors. */
export async function upstream(url: string, timeoutMs = 20_000): Promise<Response> {
  const { host } = new URL(url);
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new Error(`${host} did not respond`);
  }
  if (!res.ok) throw new Error(`${host} responded ${res.status}`);
  return res;
}

export async function upstreamJson<T>(url: string, timeoutMs?: number): Promise<T> {
  return (await (await upstream(url, timeoutMs)).json()) as T;
}

/** Turn a cached feed into a JSON response, or a 502 the client can degrade on. */
export async function respond<T>(feed: () => Promise<Fetched<T>>): Promise<Response> {
  try {
    return Response.json(await feed(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Upstream failed" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}

/** Read server-side only, so the key is never inlined into the browser bundle. */
export const nasaKey = () => process.env.NEXT_PUBLIC_NASA_API_KEY || "DEMO_KEY";

export const utcToday = () => new Date().toISOString().slice(0, 10);
