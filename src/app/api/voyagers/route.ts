import { cached, respond, upstreamJson } from "@/lib/server/upstream";
import type { VoyagerTrack } from "@/lib/spaceApis";

export const dynamic = "force-dynamic";

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Distance from Earth's centre for the next few days, from JPL Horizons. */
async function track(name: VoyagerTrack["name"], id: number): Promise<VoyagerTrack> {
  const query = new URLSearchParams({
    format: "json",
    COMMAND: `'${id}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'OBSERVER'",
    CENTER: "'500@399'",
    START_TIME: `'${day(0)}'`,
    STOP_TIME: `'${day(3)}'`,
    STEP_SIZE: "'1d'",
    QUANTITIES: "'20'",
    CSV_FORMAT: "'YES'",
    CAL_FORMAT: "'JD'",
    EXTRA_PREC: "'YES'",
  });
  const { result } = await upstreamJson<{ result: string }>(`https://ssd.jpl.nasa.gov/api/horizons.api?${query}`);
  const table = result.match(/\$\$SOE([\s\S]*?)\$\$EOE/)?.[1] ?? "";
  const points = table
    .trim()
    .split("\n")
    .map((line) => line.split(","))
    .map((c) => ({ time: (Number(c[0]) - 2_440_587.5) * 86_400_000, au: Number(c[3]) }))
    .filter((p) => Number.isFinite(p.time) && p.au > 1);
  if (points.length < 2) throw new Error("JPL Horizons returned no positions");
  return { name, points };
}

export function GET() {
  return respond(() =>
    cached<VoyagerTrack[]>("voyagers", 12 * 60, async () => {
      // Horizons asks for one request at a time.
      const one = await track("Voyager 1", -31);
      const two = await track("Voyager 2", -32);
      return { data: [one, two] };
    }, 10),
  );
}
