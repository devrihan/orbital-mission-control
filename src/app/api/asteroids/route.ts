import { cached, nasaKey, respond, upstreamJson, utcToday } from "@/lib/server/upstream";
import type { Asteroid } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

interface RawNeo {
  id: string;
  name: string;
  nasa_jpl_url: string;
  is_potentially_hazardous_asteroid: boolean;
  estimated_diameter: {
    meters: { estimated_diameter_min: number; estimated_diameter_max: number };
  };
  close_approach_data: {
    epoch_date_close_approach: number;
    relative_velocity: { kilometers_per_second: string };
    miss_distance: { lunar: string; kilometers: string };
  }[];
}

export function GET() {
  const day = utcToday();
  return respond(() =>
    cached<Asteroid[]>(`asteroids-${day}`, 60, async () => {
      const feed = await upstreamJson<{ near_earth_objects: Record<string, RawNeo[]> }>(
        `https://api.nasa.gov/neo/rest/v1/feed?start_date=${day}&end_date=${day}&api_key=${nasaKey()}`,
        30_000,
      );
      // Reshaped rather than passed through: the raw payload embeds the API key in its links.
      return {
        data: (feed.near_earth_objects[day] ?? [])
          .filter((n) => n.close_approach_data.length)
          .map((n) => {
            const pass = n.close_approach_data[0];
            return {
              id: n.id,
              name: n.name.replace(/^\((.*)\)$/, "$1"),
              url: n.nasa_jpl_url,
              hazardous: n.is_potentially_hazardous_asteroid,
              diameterMin: n.estimated_diameter.meters.estimated_diameter_min,
              diameterMax: n.estimated_diameter.meters.estimated_diameter_max,
              velocityKps: Number(pass.relative_velocity.kilometers_per_second),
              missLunar: Number(pass.miss_distance.lunar),
              missKm: Number(pass.miss_distance.kilometers),
              approach: pass.epoch_date_close_approach,
            };
          }),
      };
    }),
  );
}
