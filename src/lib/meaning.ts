/** Plain-language readings of the live numbers, shown behind "What does this mean?". */
import { agencyBadge, int, kpLevel, pending } from "./format";
import { clock, dayName, magneticLatitude, type Pass, type Place, type Shower } from "./sky";
import type { Asteroid, Astronaut, IssPosition, KpReading, Launch, WindReading } from "./spaceApis";

export function kpMeaning(kp: number, place: Place | null): string {
  const effect =
    kp >= 6.67 ? "Strong enough to disturb GPS, radio and some power grids."
    : kp >= 4.67 ? "A real geomagnetic storm: satellites feel extra drag, and aurora spreads well beyond the poles."
    : kp >= 3.67 ? "Earth's magnetic field is being jostled by the solar wind, but it is not a storm. You will not notice anything on the ground."
    : "Earth's magnetic field is calm. Phones, GPS and power grids are unaffected.";
  const overhead = 66.5 - 2 * kp;
  if (!place) return `${effect} Aurora is mostly limited to places above about ${Math.round(overhead - 8)}° magnetic latitude, such as Iceland and northern Norway.`;
  const here = Math.abs(magneticLatitude(place));
  const name = place.name.charAt(0).toUpperCase() + place.name.slice(1);
  const aurora =
    here >= overhead ? `${name} is under the aurora zone, so look up if the sky is dark and clear.`
    : here >= overhead - 8 ? `From ${place.name}, aurora could show low on the horizon with a dark, clear view towards the pole.`
    : `${name} is too far from the poles to see aurora at this level.`;
  return `${effect} ${aurora}`;
}

export function trendMeaning(readings: KpReading[]): string {
  const storms = readings.filter((r) => r.kp >= 4.67).length;
  const recent = readings.slice(-8);
  const before = readings.slice(-16, -8);
  const mean = (l: KpReading[]) => l.reduce((s, r) => s + r.kp, 0) / Math.max(1, l.length);
  const change = mean(recent) - mean(before);
  const trend = change > 0.5 ? "Activity is rising compared with the day before." : change < -0.5 ? "Activity is settling compared with the day before." : "The last day looks much like the one before.";
  return `Each column is three hours, and taller means Earth's magnetic field was more disturbed. ${storms ? `${storms * 3} of these hours reached storm level.` : "None of it reached storm level."} ${trend}`;
}

export function issMeaning(p: IssPosition): string {
  const orbit = Math.round((2 * Math.PI * (6371 + p.altitude)) / (p.velocity / 60));
  return `At ${int(p.velocity)} km/h the station circles Earth every ${orbit} minutes, so the crew sees about ${Math.round(1440 / orbit)} sunrises a day. It is only ${Math.round(p.altitude)} km up: if Earth were a football, it would skim less than a centimetre above it.`;
}

export function crewMeaning(people: Astronaut[]): string {
  const one = 8.3e9 / Math.max(1, people.length);
  const agencies = new Set(people.map((a) => a.agency).filter(Boolean)).size;
  return `That is about one person in every ${Math.round(one / 1e6)} million. ${agencies > 1 ? `They come from ${agencies} space agencies. ` : ""}The two stations are separate: ISS and Tiangong crews never meet in orbit.`;
}

export function launchMeaning(l: Launch): string {
  const orbit = l.orbit ?? "";
  const where =
    /geo/i.test(orbit) ? "It is headed far out, where satellites keep pace with Earth's spin and hang over one spot."
    : /sun-sync|polar/i.test(orbit) ? "It is headed for a pole-to-pole orbit that crosses each place at the same local time, which suits Earth imaging."
    : /low earth/i.test(orbit) ? "It is headed for low Earth orbit, a few hundred kilometres up, which takes only about nine minutes to reach."
    : /lunar|moon|helio|mars/i.test(orbit) ? "It is leaving Earth orbit altogether."
    : "";
  const status = l.statusAbbrev === "Go" ? "The date is confirmed, though weather or a late check can still delay it." : "The date is not confirmed yet, so expect it to move.";
  return `${where} ${status}`.trim();
}

export function asteroidMeaning(list: Asteroid[]): string {
  if (!list.length) return "No tracked asteroid makes a close pass today, which is unusual but nothing to read into.";
  const near = Math.min(...list.map((a) => a.missLunar));
  const danger = list.some((a) => a.hazardous)
    ? "\"Potentially hazardous\" describes the size and orbit over centuries. It does not mean an impact is expected."
    : "None of them is on the list astronomers watch for long-term risk.";
  return `None of these will hit Earth. The closest passes ${near >= 1 ? `${near.toFixed(1)} times farther away than the Moon` : "inside the Moon's distance, still a clean miss"}. ${danger}`;
}

export function windMeaning(readings: WindReading[]): string {
  const { speed } = readings[readings.length - 1];
  const minutes = Math.round(1.5e6 / speed / 60);
  const kind = speed > 500 ? "a fast stream, the kind that can stir up aurora" : speed > 400 ? "a normal breeze" : "slow and quiet";
  return `This is gas blowing off the Sun, measured 1.5 million km in front of Earth. ${Math.round(speed)} km/s is ${kind}. What the spacecraft measures now reaches us in about ${minutes} minutes, which is the warning time forecasters get.`;
}

/** Three sentences on what is happening in space today. */
export function briefing(d: {
  now: number;
  crew: Astronaut[] | null;
  launches: Launch[] | null;
  kp: KpReading[] | null;
  asteroids: Asteroid[] | null;
  place: Place | null;
  pass: Pass | null;
  shower: Shower | null;
}): string[] {
  const out: string[] = [];
  const next = d.launches && pending(d.launches, d.now)[0];
  if (d.crew) {
    const wait = next ? Date.parse(next.net) - d.now : 0;
    const when = wait > 172_800_000 ? `in ${Math.round(wait / 86_400_000)} days` : wait > 3_600_000 ? `in ${Math.round(wait / 3_600_000)} hours` : "within the hour";
    out.push(`${d.crew.length} people are living in orbit${next ? `, and the next rocket up is ${next.name.replace(" | ", " with ")}, ${when} (${agencyBadge(next).label})` : ""}.`);
  }
  const kp = d.kp?.at(-1)?.kp;
  if (kp !== undefined) {
    const level = kpLevel(kp);
    const field = level.scale === "G0" ? `Earth's magnetic field is ${level.label.toLowerCase()}` : `A ${level.label.toLowerCase()} is under way`;
    const rocks = d.asteroids?.length ? `, and ${d.asteroids.length} asteroid${d.asteroids.length === 1 ? " passes" : "s pass"} today, the closest at ${Math.round(Math.min(...d.asteroids.map((a) => a.missLunar)))} times the Moon's distance` : "";
    out.push(`${field}${rocks}.`);
  }
  if (d.place && d.pass) {
    const soon = d.pass.start - d.now < 64_800_000;
    out.push(`From ${d.place.name}, you can see the ISS ${soon ? "next" : `on ${dayName(d.pass.start, d.place)}`} at ${clock(d.pass.start, d.place)}, starting in the ${d.pass.from}.`);
  } else if (d.shower) {
    const { days } = d.shower;
    out.push(`The ${d.shower.name} meteor shower peaks ${days === 0 ? "tonight" : `in ${days} day${days === 1 ? "" : "s"}`}${d.place ? "" : ". Add your city under Tonight to see what is visible from home"}.`);
  }
  return out;
}
