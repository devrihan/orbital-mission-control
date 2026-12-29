import { cached, respond, upstreamJson } from "@/lib/server/upstream";
import type { Launch } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

interface RawLaunch {
  id: string;
  name: string;
  net: string;
  net_precision: { name: string } | null;
  status: { name: string; abbrev: string };
  launch_service_provider: { name: string; abbrev?: string } | null;
  rocket: { configuration: { full_name: string } };
  mission: {
    description: string | null;
    orbit: { name: string } | null;
    agencies?: { name: string; abbrev: string }[];
  } | null;
  pad: { name: string; latitude: string; longitude: string; location: { name: string } };
  image: string | null;
}

export function GET() {
  return respond(() =>
    cached<Launch[]>("launches-v2", 20, async () => {
      const { results } = await upstreamJson<{ results: RawLaunch[] }>(
        "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=15&mode=normal",
        30_000,
      );
      return {
        data: results.map((l) => ({
          id: l.id,
          name: l.name,
          net: l.net,
          precision: l.net_precision?.name ?? "Second",
          status: l.status.name,
          statusAbbrev: l.status.abbrev,
          provider: l.launch_service_provider?.name ?? "Unknown provider",
          agencies: [
            l.launch_service_provider?.name ?? "",
            ...(l.mission?.agencies ?? []).map((a) => a.name),
          ],
          rocket: l.rocket.configuration.full_name,
          mission: l.mission?.description ?? null,
          orbit: l.mission?.orbit?.name ?? null,
          pad: l.pad.name,
          location: l.pad.location.name,
          latitude: Number(l.pad.latitude),
          longitude: Number(l.pad.longitude),
          image: l.image,
        })),
      };
    }, 5),
  );
}
