import type { NextRequest } from "next/server";
import { cached, respond, upstreamJson } from "@/lib/server/upstream";
import type { SatelliteRecord } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

interface RawRecord {
  OBJECT_ID: string;
  OWNER: string;
  LAUNCH_DATE: string;
  LAUNCH_SITE: string;
  PERIOD: number | null;
  INCLINATION: number | null;
  APOGEE: number | null;
  PERIGEE: number | null;
}

/** CelesTrak satellite catalogue. Launch facts never change, so keep them for 30 days. */
export function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!/^\d{1,6}$/.test(id)) return Response.json({ error: "Unknown satellite" }, { status: 400 });
  return respond(() =>
    cached<SatelliteRecord>(
      `satcat-${Number(id)}`,
      30 * 24 * 60,
      async () => {
        const rows = await upstreamJson<RawRecord[]>(
          `https://celestrak.org/satcat/records.php?CATNR=${Number(id)}&FORMAT=JSON`,
        );
        const r = rows[0];
        if (!r) throw new Error("No catalogue entry");
        return {
          data: {
            owner: r.OWNER,
            launchDate: r.LAUNCH_DATE,
            launchSite: r.LAUNCH_SITE,
            designator: r.OBJECT_ID,
            period: r.PERIOD,
            inclination: r.INCLINATION,
            apogee: r.APOGEE,
            perigee: r.PERIGEE,
          },
        };
      },
      30,
    ),
  );
}
