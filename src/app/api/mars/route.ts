import type { NextRequest } from "next/server";
import { isRover, MARS_CAMERAS, type MarsRover } from "@/lib/mars";
import { cached, respond, upstreamJson } from "@/lib/server/upstream";
import type { MarsFeed, MarsPhoto } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

/**
 * api.nasa.gov/mars-photos was shut down, so this reads the raw image feeds
 * that power mars.nasa.gov itself.
 */
interface RawMsl {
  items: {
    id: number;
    sol: number;
    instrument: string;
    https_url?: string;
    url: string;
    date_taken: string;
  }[];
}
interface RawM20 {
  images: {
    imageid: string;
    sol: number;
    sample_type: string;
    date_taken_utc: string;
    camera: { instrument: string };
    image_files: { medium: string; large: string };
  }[];
}

const QUERY_MS = 20_000;

async function photos(rover: MarsRover, camera: string, count: number): Promise<MarsPhoto[]> {
  const search = MARS_CAMERAS[rover][camera].join("%7C");
  if (rover === "curiosity") {
    const { items } = await upstreamJson<RawMsl>(
      `https://mars.nasa.gov/api/v1/raw_image_items/?order=sol+desc,date_taken+desc&per_page=${count}&page=0&condition_1=msl:mission&search=${search}&extended=thumbnail::sample_type::noteq`,
      QUERY_MS,
    );
    return items.map((p) => {
      const url = (p.https_url || p.url).replace(/^http:/, "https:");
      return { id: `msl-${p.id}`, sol: p.sol, camera, earthDate: p.date_taken, thumb: url, full: url };
    });
  }
  const { images } = await upstreamJson<RawM20>(
    `https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=${count}&page=0&order=sol+desc&search=${search}`,
    QUERY_MS,
  );
  // Filtering here because the feed's own sample_type filter is several times slower.
  return images.filter((p) => p.sample_type.toLowerCase() === "full").map((p) => ({
    id: p.imageid,
    sol: p.sol,
    camera,
    earthDate: `${p.date_taken_utc.replace(/Z$/, "")}Z`,
    thumb: p.image_files.medium,
    full: p.image_files.large,
  }));
}

async function position(rover: MarsRover): Promise<MarsFeed["position"]> {
  const id = rover === "curiosity" ? "MSL" : "M20";
  try {
    const { features } = await upstreamJson<{
      features: { properties: { lat: number; lon: number; sol: number } }[];
    }>(`https://mars.nasa.gov/mmgis-maps/${id}/Layers/json/${id}_waypoints_current.json`, 10_000);
    const p = features[0].properties;
    return { latitude: p.lat, longitude: p.lon, sol: p.sol };
  } catch {
    return null;
  }
}

export function GET(request: NextRequest) {
  const rover = request.nextUrl.searchParams.get("rover");
  const camera = request.nextUrl.searchParams.get("camera") ?? "All";
  if (!isRover(rover) || (camera !== "All" && !Object.hasOwn(MARS_CAMERAS[rover], camera))) {
    return Response.json({ error: "Unknown rover or camera" }, { status: 400 });
  }
  return respond(() =>
    cached<MarsFeed>(`mars-${rover}-${camera}`, 60, async () => {
      const cameras = camera === "All" ? Object.keys(MARS_CAMERAS[rover]) : [camera];
      const [pos, ...lists] = await Promise.all([
        position(rover),
        ...cameras.map((c) =>
          photos(rover, c, camera === "All" ? 6 : 24).catch(() => null),
        ),
      ]);
      const ok = lists.filter((l) => l !== null);
      if (!ok.length) throw new Error("mars.nasa.gov did not respond");
      return {
        data: { rover, photos: ok.flat().sort((a, b) => b.sol - a.sol), position: pos },
        degraded: ok.length < lists.length,
      };
    }),
  );
}
