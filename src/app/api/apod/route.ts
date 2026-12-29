import { cached, nasaKey, respond, upstream, upstreamJson } from "@/lib/server/upstream";
import type { Apod } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

interface RawApod {
  title: string;
  date: string;
  explanation: string;
  media_type: string;
  url?: string;
  hdurl?: string;
  copyright?: string;
}

async function fromApi(): Promise<Apod> {
  const a = await upstreamJson<RawApod>(
    `https://api.nasa.gov/planetary/apod?api_key=${nasaKey()}`,
    8_000,
  );
  return {
    title: a.title,
    date: a.date,
    explanation: a.explanation,
    mediaType: a.media_type === "image" || a.media_type === "video" ? a.media_type : "other",
    url: (a.url ?? "https://apod.nasa.gov/").replace(/^\/\//, "https://"),
    hdurl: a.hdurl ?? null,
    credit: a.copyright?.replace(/\s+/g, " ").trim() ?? null,
  };
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
};
const toText = (html: string) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([\da-f]+);/gi, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&(\w+);/g, (m, n: string) => ENTITIES[n] ?? m)
    .replace(/\s+/g, " ")
    .trim();

/** The same picture as published on science.nasa.gov, for when the APOD API is down. */
async function fromNasaScience(): Promise<Apod> {
  const { results } = await upstreamJson<{
    results: { title: string; url: string; image_url: string; published_at: string }[];
  }>("https://api.spaceflightnewsapi.net/v4/articles/?limit=5&title_contains=APOD");
  const post = results.find((r) => r.url.startsWith("https://science.nasa.gov/image-article/apod-"));
  if (!post) throw new Error("No APOD article found");

  const html = await (await upstream(post.url)).text();
  const text = toText(html.slice(Math.max(0, html.indexOf("<main"))));
  const explanation = text.match(/Explanation:\s*(.+?)\s*Tomorrow['’]s picture:/)?.[1];
  const image = (html.match(/property="og:image" content="([^"?]+)/)?.[1] ?? post.image_url).split("?")[0];
  if (!explanation || !image.startsWith("https://")) throw new Error("APOD article not readable");
  return {
    title: post.title.replace(/^APOD:\s*\d{4} \w+ \d+\s*[–:-]\s*/, ""),
    date: post.published_at.slice(0, 10),
    explanation,
    mediaType: "image",
    url: `${image}?w=1280`,
    hdurl: image,
    credit: text.match(/Credit:\s*(.+?)\s*Authors & editors:/)?.[1] ?? null,
  };
}

export function GET() {
  return respond(() =>
    cached<Apod>("apod", 60, async () => {
      try {
        return { data: await fromApi() };
      } catch {
        return {
          data: await fromNasaScience(),
          degraded: true,
          note: "APOD API is down; showing today's entry from science.nasa.gov",
        };
      }
    }),
  );
}
