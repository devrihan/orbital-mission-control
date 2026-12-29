"use client";

import { MapPin } from "lucide-react";
import type { Feed } from "@/hooks/useFeed";
import { useNow } from "@/hooks/useNow";
import { agencyBadge, launchClock, pending, utcStamp } from "@/lib/format";
import type { PadSite } from "@/lib/pads";
import type { Launch } from "@/lib/spaceApis";
import { Empty, SignalPill, Skeleton, Ticking } from "./ui";

export function AgencyBadge({ launch }: { launch: Launch }) {
  const badge = agencyBadge(launch);
  return <span className={`max-w-44 truncate rounded-full px-2.5 py-0.5 text-xs font-normal ${badge.className}`}>{badge.label}</span>;
}

export function LaunchDetails({ launch: l, now }: { launch: Launch; now: number }) {
  const exact = /^(second|minute|hour)/i.test(l.precision);
  return (
    <div>
      {l.image && <img src={l.image} alt="" className="mb-3 h-36 w-full rounded-2xl object-cover" loading="lazy" />}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xl text-white"><Ticking>{launchClock(l, now)}</Ticking></span>
        <AgencyBadge launch={l} />
      </div>
      <h3 className="mt-1.5 font-normal leading-snug text-white">{l.name}</h3>
      <p className="mt-0.5 text-sm text-neutral-400">{l.pad}, {l.location}</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-neutral-400">Provider</dt><dd className="text-neutral-200">{l.provider}</dd>
        <dt className="text-neutral-400">Orbit</dt><dd className="text-neutral-200">{l.orbit ?? "Not announced"}</dd>
        <dt className="text-neutral-400">Status</dt><dd className="text-neutral-200">{l.status}</dd>
        {exact && <><dt className="text-neutral-400">Liftoff</dt><dd className="text-neutral-200">{utcStamp(l.net)}</dd></>}
      </dl>
      {l.mission && <p className="mt-3 line-clamp-5 text-sm leading-relaxed text-neutral-400">{l.mission}</p>}
    </div>
  );
}

export default function LaunchesView({ launches, sites, onShowSite }: {
  launches: Feed<Launch[]>;
  sites: PadSite[];
  onShowSite: (id: string) => void;
}) {
  const now = useNow();
  const upcoming = launches.data ? pending(launches.data, now) : [];
  return (
    <>
      <SignalPill feed={launches} />
      {launches.loading && <Skeleton rows={6} />}
      {launches.failed && <Empty>The launch schedule is not responding. It retries every five minutes.</Empty>}
      {launches.data && !upcoming.length && <Empty>No upcoming launches listed.</Empty>}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {upcoming.map((l) => {
          const site = sites.find((s) => s.launches.some((x) => x.id === l.id));
          return (
            <li key={l.id} className="card flex flex-col justify-between p-4">
              <LaunchDetails launch={l} now={now} />
              {site && (
                <button type="button" onClick={() => onShowSite(site.id)} className="mt-4 flex w-fit items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20">
                  <MapPin size={15} aria-hidden />Show on globe
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
