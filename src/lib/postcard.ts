import { LANDING_SITES, ROVER_NAMES } from "./mars";
import type { MarsFeed, MarsPhoto } from "./spaceApis";
import { lat, lng } from "./format";

const W = 1600;
const H = 1200;
const BAND = 210;
const EDGE = 40;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The photo could not be loaded"));
    img.src = src;
  });
}

/** Draw the stamped postcard and return it as a JPEG. */
export async function renderPostcard(photo: MarsPhoto, position: MarsFeed["position"], rover: MarsFeed["rover"]): Promise<Blob> {
  const style = getComputedStyle(document.documentElement);
  const sans = `${style.getPropertyValue("--font-outfit") || "sans-serif"}, sans-serif`;
  const mono = `${style.getPropertyValue("--font-outfit") || "monospace"}, monospace`;
  const [img] = await Promise.all([
    loadImage(`/api/mars-image?url=${encodeURIComponent(photo.full)}`),
    document.fonts.load(`400 60px ${sans}`),
    document.fonts.load(`500 28px ${mono}`),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);

  // Photo: cover the frame, except very wide or tall strips, which are shown whole.
  const fw = W - EDGE * 2;
  const fh = H - EDGE * 2 - BAND;
  const ratio = img.width / img.height / (fw / fh);
  const scale = (ratio > 1.8 || ratio < 0.55 ? Math.min : Math.max)(fw / img.width, fh / img.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(EDGE, EDGE, fw, fh);
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    img,
    EDGE + (fw - img.width * scale) / 2,
    EDGE + (fh - img.height * scale) / 2,
    img.width * scale,
    img.height * scale,
  );
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.strokeRect(EDGE, EDGE, fw, fh);

  const top = EDGE + fh;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `400 60px ${sans}`;
  ctx.fillText(ROVER_NAMES[rover], EDGE, top + 82);
  ctx.fillStyle = "#A3A3A3";
  ctx.font = `500 26px ${sans}`;
  ctx.fillText(`${LANDING_SITES[rover]}, Mars`, EDGE, top + 124);
  ctx.fillText(`${photo.camera}, ${photo.earthDate.slice(0, 10)}`, EDGE, top + 164);
  ctx.font = `400 18px ${sans}`;
  ctx.fillStyle = "#8A8A8A";
  ctx.fillText("Image: NASA/JPL-Caltech", EDGE, top + 200);

  ctx.textAlign = "right";
  ctx.fillStyle = "#FF7A3D";
  ctx.font = `500 60px ${mono}`;
  ctx.fillText(`SOL ${photo.sol}`, W - EDGE, top + 82);
  if (position) {
    ctx.fillStyle = "#E5E5E5";
    ctx.font = `500 26px ${mono}`;
    ctx.fillText(`${lat(position.latitude, 4)} ${lng(position.longitude, 4)}`, W - EDGE, top + 124);
    ctx.fillStyle = "#A3A3A3";
    ctx.font = `400 20px ${mono}`;
    ctx.fillText(`Rover position, sol ${position.sol}`, W - EDGE, top + 160);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), "image/jpeg", 0.92),
  );
}
