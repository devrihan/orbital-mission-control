import { Body, GeoVector, HelioVector } from "astronomy-engine";

export type BodyId = "Sun" | "Mercury" | "Venus" | "Earth" | "Mars" | "Jupiter" | "Saturn" | "Uranus" | "Neptune";

const MAPS = "https://upload.wikimedia.org/wikipedia/commons";
const map = (path: string) => `${MAPS}/${path}`;

/** Surface maps by Solar System Scope, CC BY 4.0. Credit is shown on the page and has to stay. */
export const TEXTURES = {
  Sun: map("c/cb/Solarsystemscope_texture_2k_sun.jpg"),
  Mercury: map("9/92/Solarsystemscope_texture_2k_mercury.jpg"),
  Venus: map("6/63/Solarsystemscope_texture_2k_venus_atmosphere.jpg"),
  Earth: map("c/c3/Solarsystemscope_texture_2k_earth_daymap.jpg"),
  Mars: map("4/46/Solarsystemscope_texture_2k_mars.jpg"),
  Jupiter: map("b/be/Solarsystemscope_texture_2k_jupiter.jpg"),
  Saturn: map("e/ea/Solarsystemscope_texture_2k_saturn.jpg"),
  Uranus: map("9/95/Solarsystemscope_texture_2k_uranus.jpg"),
  Neptune: map("1/1e/Solarsystemscope_texture_2k_neptune.jpg"),
  earthNight: map("2/2f/Solarsystemscope_texture_2k_earth_nightmap.jpg"),
  earthClouds: map("e/ed/Solarsystemscope_texture_2k_earth_clouds.jpg"),
  moon: map("2/26/Solarsystemscope_texture_2k_moon.jpg"),
  saturnRing: map("7/7d/Solarsystemscope_texture_2k_saturn_ring_alpha.png"),
  milkyWay: map("8/85/Solarsystemscope_texture_8k_stars_milky_way.jpg"),
};

export interface BodyInfo {
  id: BodyId;
  color: string;
  /** Mean radius in km. */
  radius: number;
  /** Orbital period in days; 0 for the Sun. */
  year: number;
  /** Edge glow of the atmosphere, where there is one worth seeing. */
  air?: string;
  tagline: string;
  facts: [string, string][];
  story: string;
}

export const BODIES: BodyInfo[] = [
  {
    id: "Sun", color: "#FFB84D", radius: 695_700, year: 0,
    tagline: "The star everything here circles",
    facts: [["Surface", "5,500 °C"], ["Width", "109 Earths"], ["Spins once in", "About 25 days"], ["Age", "4.6 billion years"]],
    story: "It holds 99.8% of all the mass in the solar system. The light you see left its surface about eight minutes ago, but took many thousands of years to work its way out from the core.",
  },
  {
    id: "Mercury", color: "#B5ADA6", radius: 2439.7, year: 87.969,
    tagline: "Small, scorched and fast",
    facts: [["Day to night", "430 to -180 °C"], ["Width", "0.38 Earths"], ["Year", "88 days"], ["Moons", "None"]],
    story: "One sunrise to the next takes 176 Earth days, which is two of its years. With almost no air to hold heat, it swings from hot enough to melt lead to colder than Antarctica.",
  },
  {
    id: "Venus", color: "#E8C98F", radius: 6051.8, year: 224.701, air: "#F3DDA8",
    tagline: "Earth's overheated twin",
    facts: [["Surface", "465 °C"], ["Width", "0.95 Earths"], ["Year", "225 days"], ["Moons", "None"]],
    story: "The hottest planet, because its thick carbon dioxide air traps heat. It spins backwards, so the Sun rises in the west. What you see here is cloud; the ground is always hidden.",
  },
  {
    id: "Earth", color: "#6FA8FF", radius: 6371, year: 365.256, air: "#6FB1FF",
    tagline: "Home",
    facts: [["Average", "15 °C"], ["Width", "12,742 km"], ["Year", "365.26 days"], ["Moons", "1"]],
    story: "The only place known to have life, and the only planet with oceans on its surface. The daylight side and the city lights match the time shown.",
  },
  {
    id: "Mars", color: "#E0704A", radius: 3389.5, year: 686.98, air: "#E9A47E",
    tagline: "The rusty desert",
    facts: [["Average", "-65 °C"], ["Width", "0.53 Earths"], ["Year", "687 days"], ["Moons", "2"]],
    story: "Olympus Mons, its largest volcano, is about two and a half times as tall as Everest. Curiosity and Perseverance are driving there now; their photos are in the Mars studio.",
  },
  {
    id: "Jupiter", color: "#D9AE86", radius: 69_911, year: 4332.59, air: "#E8CBA8",
    tagline: "The giant",
    facts: [["Cloud tops", "-110 °C"], ["Width", "11 Earths"], ["Year", "11.9 years"], ["Moons", "More than 95"]],
    story: "Heavier than all the other planets put together. The Great Red Spot is a storm wider than Earth that has raged for well over a century. The four dots beside it are the moons Galileo saw in 1610.",
  },
  {
    id: "Saturn", color: "#E6D2A0", radius: 58_232, year: 10_759.22, air: "#F0E0B8",
    tagline: "The one with the rings",
    facts: [["Cloud tops", "-140 °C"], ["Width", "9 Earths"], ["Year", "29.4 years"], ["Moons", "More than 270"]],
    story: "The rings are countless pieces of ice, from dust to house-sized lumps. They stretch about 280,000 km across but are mostly only tens of metres thick. Saturn is light enough for its size to float on water.",
  },
  {
    id: "Uranus", color: "#A6E3E9", radius: 25_362, year: 30_688.5, air: "#C4F1F5",
    tagline: "The planet on its side",
    facts: [["Cloud tops", "-195 °C"], ["Width", "4 Earths"], ["Year", "84 years"], ["Moons", "At least 28"]],
    story: "Tipped over by 98 degrees, it rolls around the Sun on its side, so each pole gets about 42 years of daylight and then 42 years of night. Only Voyager 2 has ever visited.",
  },
  {
    id: "Neptune", color: "#5F8DF5", radius: 24_622, year: 60_182, air: "#7FA8FF",
    tagline: "Dark, cold and windy",
    facts: [["Cloud tops", "-200 °C"], ["Width", "3.9 Earths"], ["Year", "165 years"], ["Moons", "At least 16"]],
    story: "It was found with maths before anyone saw it, from the way it tugged on Uranus. Its winds are the fastest known on any planet, around 2,000 km/h.",
  },
];

/** Straight-line distances in astronomical units. */
export function distances(id: BodyId, date: Date): { sun: number | null; earth: number | null } {
  const body = Body[id];
  return {
    sun: id === "Sun" ? null : HelioVector(body, date).Length(),
    earth: id === "Earth" ? null : GeoVector(body, date, false).Length(),
  };
}
