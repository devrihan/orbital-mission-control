"use client";

import { ExternalLink, Newspaper, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useFeed } from "@/hooks/useFeed";
import { useNow } from "@/hooks/useNow";
import { ago } from "@/lib/format";
import { getNews, type NewsItem, type NewsTab } from "@/lib/spaceApis";
import { Empty, Segmented, SignalPill, Skeleton } from "./ui";

const TABS: { value: NewsTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "article", label: "Breaking News" },
  { value: "blog", label: "Mission Blogs" },
  { value: "report", label: "ISS Reports" },
];

export default function NewsWire() {
  const now = useNow();
  const [tab, setTab] = useState<NewsTab>("all");
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim().toLowerCase()), 400);
    return () => clearTimeout(t);
  }, [text]);

  const wire = useFeed(`news-${tab}`, () => getNews(tab, ""), { ttlMinutes: 10, pollSeconds: 300 });
  const search = useFeed(`news-${tab}${query ? `-q-${query}` : ""}`, () => getNews(tab, query), {
    ttlMinutes: 10,
    pollSeconds: 300,
  });

  // Filter what is already loaded on every keystroke, then swap in archive results.
  const typed = text.trim().toLowerCase();
  const settled = typed === query && search.data;
  const items = settled
    ? search.data
    : wire.data?.filter((n) => !typed || `${n.title} ${n.summary} ${n.site}`.toLowerCase().includes(typed));
  const feed = query ? search : wire;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="flex w-full max-w-md items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-4 focus-within:border-white/40">
          <Search size={17} className="text-neutral-400" aria-hidden />
          <span className="sr-only">Search news</span>
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search news"
            className="w-full bg-transparent py-2.5 text-white outline-none placeholder:text-neutral-400"
          />
        </label>
        <Segmented label="News type" options={TABS} value={tab} onChange={setTab} />
        <SignalPill feed={feed} />
      </div>
      {!items?.length && feed.loading && <Skeleton rows={6} />}
      {!items?.length && feed.failed && <Empty>The news wire is not responding.</Empty>}
      {items && !items.length && !feed.loading && !feed.failed && (
        <Empty>{typed ? `Nothing found for "${text.trim()}".` : "No stories yet."}</Empty>
      )}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items?.map((n) => <Story key={n.id} item={n} now={now} />)}</ul>
    </>
  );
}

function Story({ item: n, now }: { item: NewsItem; now: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <li className="card overflow-hidden">
      <a href={n.url} target="_blank" rel="noopener noreferrer" className="group flex h-full gap-4 p-4 transition-colors hover:bg-white/5">
        {n.image && !broken ? (
          <img
            src={n.image}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            className="size-24 shrink-0 rounded-2xl bg-neutral-800 object-cover"
          />
        ) : (
          <span className="grid size-24 shrink-0 place-items-center rounded-2xl bg-neutral-800/60 text-neutral-400" aria-hidden>
            <Newspaper size={18} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-xs">
            <span className="truncate rounded-full bg-white/10 px-2.5 py-0.5 text-white">{n.site}</span>
            <span className="shrink-0 text-neutral-400">{now ? ago(n.published, now) : ""}</span>
            <ExternalLink size={11} className="ml-auto shrink-0 text-neutral-400 group-hover:text-ember" aria-hidden />
          </span>
          <span className="mt-1 line-clamp-2 font-normal leading-snug text-neutral-100">{n.title}</span>
          <span className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-neutral-400">{n.summary}</span>
        </span>
      </a>
    </li>
  );
}
