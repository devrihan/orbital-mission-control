import { cached, respond, upstreamJson } from "@/lib/server/upstream";
import type { Astronaut } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

interface RawAstronaut {
  name: string;
  nationality: string;
  type: { name: string } | null;
  agency: { name: string; abbrev?: string } | null;
  profile_image_thumbnail: string | null;
  flights?: { name: string; net: string }[];
}

const AGENCY: Record<string, string> = {
  "National Aeronautics and Space Administration": "NASA",
  "Russian Federal Space Agency (ROSCOSMOS)": "Roscosmos",
  "China National Space Administration": "CNSA",
  "European Space Agency": "ESA",
  "Canadian Space Agency": "CSA",
  "Japan Aerospace Exploration Agency": "JAXA",
  "Indian Space Research Organization": "ISRO",
};

function stationFor(craft: string): string | null {
  if (/shenzhou/i.test(craft)) return "Tiangong";
  if (/soyuz|crew-\d|dragon|starliner|axiom|ax-\d/i.test(craft)) return "ISS";
  return null;
}

export function GET() {
  return respond(() =>
    cached<Astronaut[]>("astronauts", 180, async () => {
      try {
        const { results } = await upstreamJson<{ results: RawAstronaut[] }>(
          "https://ll.thespacedevs.com/2.2.0/astronaut/?in_space=true&limit=25&mode=detailed",
          30_000,
        );
        const data = results
          // Launch Library lists Laika and the Starman mannequin as "in space".
          .filter((a) => a.type?.name !== "Non-Human")
          .map((a) => {
            const flight = [...(a.flights ?? [])].sort((x, y) => y.net.localeCompare(x.net))[0];
            const craft = flight?.name.split("|").pop()?.trim() ?? "Unknown spacecraft";
            return {
              name: a.name,
              agency: a.agency ? (AGENCY[a.agency.name] ?? a.agency.name) : "Private",
              nationality: a.nationality,
              craft,
              station: stationFor(flight?.name ?? ""),
              image: a.profile_image_thumbnail,
            };
          })
          .sort((a, b) => (a.station ?? "").localeCompare(b.station ?? "") || a.craft.localeCompare(b.craft));
        if (!data.length) throw new Error("Roster was empty");
        return { data };
      } catch {
        const { people } = await upstreamJson<{ people: { name: string; craft: string }[] }>(
          "http://api.open-notify.org/astros.json",
        );
        return {
          data: people.map((p) => ({
            name: p.name,
            agency: "",
            nationality: "",
            craft: p.craft,
            station: p.craft,
            image: null,
          })),
          degraded: true,
          note: "Backup roster from Open Notify, which can be years out of date",
        };
      }
    }, 15),
  );
}
