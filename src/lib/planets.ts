export interface World {
  name: string;
  /** Surface (or cloud-top) gravity relative to Earth. */
  gravity: number;
  /** Length of its year in Earth days; null for the Moon, which shares ours. */
  year: number | null;
  color: string;
}

export const WORLDS: World[] = [
  { name: "Mercury", gravity: 0.378, year: 87.969, color: "#A8A29E" },
  { name: "Venus", gravity: 0.907, year: 224.701, color: "#E9C98B" },
  { name: "Moon", gravity: 0.166, year: null, color: "#D6D3D1" },
  { name: "Mars", gravity: 0.377, year: 686.98, color: "#E0653A" },
  { name: "Jupiter", gravity: 2.36, year: 4332.59, color: "#D9A877" },
  { name: "Saturn", gravity: 0.916, year: 10759.22, color: "#E8D29B" },
  { name: "Uranus", gravity: 0.889, year: 30688.5, color: "#9BDDE3" },
  { name: "Neptune", gravity: 1.12, year: 60182, color: "#5B86E5" },
];

const W = 1600;
const H = 1200;

/** Shareable card, drawn locally; nothing is uploaded. */
export async function renderPlanetCard(rows: { world: World; weight: string; age: string }[], earth: string): Promise<Blob> {
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-outfit") || "sans-serif";
  await Promise.all([document.fonts.load(`300 72px ${font}`), document.fonts.load(`400 34px ${font}`)]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.8, H * 1.1, 0, W * 0.8, H * 1.1, 1000);
  glow.addColorStop(0, "rgba(255,122,61,0.4)");
  glow.addColorStop(1, "rgba(255,122,61,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#fff";
  ctx.font = `300 72px ${font}`;
  ctx.fillText("Me, across the solar system", 90, 150);
  ctx.fillStyle = "#A3A3A3";
  ctx.font = `400 34px ${font}`;
  ctx.fillText(earth, 90, 210);

  rows.forEach(({ world, weight, age }, i) => {
    const y = 320 + i * 102;
    ctx.fillStyle = world.color;
    ctx.beginPath();
    ctx.arc(120, y - 12, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `400 40px ${font}`;
    ctx.fillStyle = "#fff";
    ctx.fillText(world.name, 180, y);
    ctx.fillText(weight, 620, y);
    ctx.fillStyle = "#D4D4D4";
    ctx.fillText(age, 980, y);
  });
  ctx.fillStyle = "#8A8A8A";
  ctx.font = `400 26px ${font}`;
  ctx.fillText("Orbital Mission Control", 90, H - 50);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), "image/png"),
  );
}
