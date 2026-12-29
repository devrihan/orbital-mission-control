import { cached, respond, upstreamJson } from "@/lib/server/upstream";
import type { WindReading } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

interface RawWind {
  time_tag: string;
  active: boolean;
  proton_speed: number | null;
  proton_density: number | null;
}

/**
 * NOAA retired products/solar-wind/plasma-5-minute.json. This is its live
 * successor: 1-minute plasma from the active L1 spacecraft (~2.5 MB, trimmed here).
 */
export function GET() {
  return respond(() =>
    cached<WindReading[]>("solar-wind", 2, async () => {
      const rows = await upstreamJson<RawWind[]>(
        "https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json",
        30_000,
      );
      const readings = rows
        .filter((r) => r.active && r.proton_speed !== null)
        .map((r) => ({
          time: Date.parse(r.time_tag.replace(/Z?$/, "Z")),
          speed: r.proton_speed as number,
          density: r.proton_density,
        }))
        .sort((a, b) => a.time - b.time);
      if (!readings.length) throw new Error("No active solar wind readings");
      const since = readings[readings.length - 1].time - 3 * 3_600_000;
      return { data: readings.filter((r) => r.time >= since) };
    }),
  );
}
