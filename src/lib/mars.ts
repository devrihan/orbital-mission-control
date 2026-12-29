export type MarsRover = "curiosity" | "perseverance";

/** Camera filter label -> raw instrument ids used by mars.nasa.gov. */
export const MARS_CAMERAS: Record<MarsRover, Record<string, string[]>> = {
  curiosity: {
    Mastcam: ["MAST_LEFT", "MAST_RIGHT"],
    Navcam: ["NAV_LEFT_A", "NAV_LEFT_B", "NAV_RIGHT_A", "NAV_RIGHT_B"],
    "Front Hazcam": ["FHAZ_LEFT_A", "FHAZ_LEFT_B", "FHAZ_RIGHT_A", "FHAZ_RIGHT_B"],
    "Rear Hazcam": ["RHAZ_LEFT_A", "RHAZ_LEFT_B", "RHAZ_RIGHT_A", "RHAZ_RIGHT_B"],
    MAHLI: ["MAHLI"],
    ChemCam: ["CHEMCAM_RMI"],
  },
  perseverance: {
    "Mastcam-Z": ["MCZ_LEFT", "MCZ_RIGHT"],
    Navcam: ["NAVCAM_LEFT", "NAVCAM_RIGHT"],
    "Front Hazcam": ["FRONT_HAZCAM_LEFT_A", "FRONT_HAZCAM_RIGHT_A"],
    "Rear Hazcam": ["REAR_HAZCAM_LEFT", "REAR_HAZCAM_RIGHT"],
    WATSON: ["SHERLOC_WATSON"],
    SuperCam: ["SUPERCAM_RMI"],
  },
};

export const ROVER_NAMES: Record<MarsRover, string> = {
  curiosity: "Curiosity",
  perseverance: "Perseverance",
};

export const LANDING_SITES: Record<MarsRover, string> = {
  curiosity: "Gale Crater",
  perseverance: "Jezero Crater",
};

export const isRover = (v: string | null): v is MarsRover =>
  v === "curiosity" || v === "perseverance";

const IMAGE_PATH = /^\/(msl-raw-images|mars2020-raw-images)\/[\w./-]+\.(jpe?g|png)$/i;

/** Only raw rover imagery on mars.nasa.gov may go through the image proxy. */
export function isAllowedMarsImage(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (
      u.protocol === "https:" &&
      u.host === "mars.nasa.gov" &&
      !u.username &&
      !u.password &&
      !u.search &&
      IMAGE_PATH.test(u.pathname)
    );
  } catch {
    return false;
  }
}
