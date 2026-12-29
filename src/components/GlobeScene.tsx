"use client";

import { useEffect, useMemo, useRef, useState, type RefObject, memo, useCallback } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import type { SatRec } from "satellite.js";
import * as THREE from "three";
import { int, lat, launchClock, lng } from "@/lib/format";
import { locate, orbitLoop, subsolar, toSatrec } from "@/lib/orbit";
import type { PadSite } from "@/lib/pads";
import type { IssPosition, SatelliteSet, SatelliteTle, SatGroup } from "@/lib/spaceApis";

export interface Layers {
  iss: boolean;
  pads: boolean;
  swarm: boolean;
  daylight: boolean;
}

export const SAT_COLORS: Record<SatGroup, string> = {
  Starlink: "#38BDF8",
  GPS: "#DB2777",
  "Earth observation": "#10B981",
  Notable: "#E2E8F0",
};

export interface GlobeSceneProps {
  layers: Layers;
  autoRotate: boolean;
  /** Bump to return to the home view. */
  resetCount: number;
  iss: IssPosition | null;
  satellites: SatelliteSet | null;
  sites: PadSite[];
  selectedSite: PadSite | null;
  onSelectSite: (site: PadSite) => void;
  /** Net zoom steps: each +1 moves the camera closer. */
  zoom: number;
  /** Camera flies just behind the station, looking ahead along its path. */
  ride: boolean;
  /** Ride speed: 1 is real time. */
  rideSpeed: number;
  selectedSatellite: SatelliteTle | null;
  onSelectSatellite: (tle: SatelliteTle) => void;
  /** HTML element kept pinned to the station every frame. */
  callout: RefObject<HTMLDivElement | null>;
}

const EARTH_KM = 6371;
const GLOBE_R = 100;
const HOME = { lat: 18, lng: 60, altitude: 2.15 };

/** True scale up to 2,000 km; higher orbits are log-compressed so GPS stays in frame. */
function displayAltitude(km: number): number {
  return km <= 2000 ? km / EARTH_KM : 2000 / EARTH_KM + Math.log10(km / 2000) * 0.4;
}

/** Globe labels are raw HTML strings, and names come from external APIs. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tip = (title: string, ...lines: string[]) =>
  `<div class="globe-tip"><b>${esc(title)}</b>${lines.map(esc).join("<br>")}</div>`;

/* ------------------------------------------------------------- 3D objects */

interface SatDatum {
  tle: SatelliteTle;
  name: string;
  group: SatGroup;
  satrec: SatRec;
  lat: number;
  lng: number;
  alt: number;
  km: number;
}

const satGeometry = new THREE.OctahedronGeometry(0.75, 1);
// Invisible, larger sphere so a few-pixel satellite is still easy to hover.
const satHitGeometry = new THREE.SphereGeometry(2, 6, 4);
const satHitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const satMaterials = Object.fromEntries(
  Object.entries(SAT_COLORS).map(([g, color]) => [g, new THREE.MeshBasicMaterial({ color })]),
) as Record<SatGroup, THREE.MeshBasicMaterial>;

function makeSatellite(d: object): THREE.Object3D {
  const mesh = new THREE.Mesh(satGeometry, satMaterials[(d as SatDatum).group]);
  mesh.add(new THREE.Mesh(satHitGeometry, satHitMaterial));
  return mesh;
}

/** Solar wing: dark gold cells with a pale spine, painted once and shared. */
function wingTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#4A2E12";
    ctx.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 ? "#B87432" : "#A5652A";
        ctx.fillRect(x * 8 + 1, y * 8 + 1, 7, 7);
      }
    }
    ctx.fillStyle = "#E7D3B0";
    ctx.fillRect(30, 0, 4, 256);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Simplified station for the chase view: +z is the flight direction, +y is up. */
function makeStation() {
  const station = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    station.add(mesh);
    return mesh;
  };
  const metal = (color: string) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.18 });
  const white = metal("#F2F2EE");
  const grey = metal("#9CA3AF");
  const hull = (r: number, length: number, x: number, y: number, z: number, across = false) => {
    const mesh = add(new THREE.CylinderGeometry(r, r, length, 20), white, x, y, z);
    if (across) mesh.rotation.z = Math.PI / 2;
    else mesh.rotation.x = Math.PI / 2;
    // Darker collars where modules join.
    for (const end of [-1, 1]) {
      const collar = add(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.05, 20), grey, across ? x + (end * length) / 2 : x, y, across ? z : z + (end * length) / 2);
      collar.rotation.copy(mesh.rotation);
    }
  };
  // Truss
  add(new THREE.BoxGeometry(4.6, 0.09, 0.12), grey, 0, 0.1, 0);
  // Pressurised modules
  hull(0.12, 0.6, 0, -0.08, 0.05);
  hull(0.12, 0.62, 0, -0.08, 0.7);
  hull(0.1, 0.55, 0, -0.08, -0.57);
  hull(0.12, 0.7, 0, -0.08, -1.2);
  hull(0.12, 0.6, -0.42, -0.08, 0.85, true);
  hull(0.12, 0.75, 0.5, -0.08, 0.85, true);
  // Radiators
  for (const x of [-0.75, 0.75]) add(new THREE.BoxGeometry(0.34, 0.02, 0.95), metal("#E5E7EB"), x, 0.08, -0.58);
  // Eight solar wings in four pairs
  const map = wingTexture();
  const wing = new THREE.MeshLambertMaterial({ map, emissive: "#FFFFFF", emissiveMap: map, emissiveIntensity: 0.3 });
  const panel = new THREE.BoxGeometry(0.44, 0.015, 1.45);
  for (const x of [-2.2, -1.62, 1.62, 2.2]) {
    for (const z of [-0.86, 0.86]) add(panel, wing, x, 0.12, z).rotation.z = 0.12;
  }
  station.scale.setScalar(1.8);
  station.visible = false;
  return station;
}

/** Backdrop for the ride only; far enough out to sit behind everything. */
function makeStars() {
  const points = new Float32Array(1400 * 3);
  const v = new THREE.Vector3();
  for (let n = 0; n < 1400; n++) v.randomDirection().multiplyScalar(4000).toArray(points, n * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(points, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: "#DCE6FF", size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.7, depthWrite: false }),
  );
}

function makeIss() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 20, 20),
    new THREE.MeshBasicMaterial({ color: "#F8FAFC" }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 20, 20),
    new THREE.MeshBasicMaterial({
      color: "#FF7A3D",
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const station = makeStation();
  group.add(core, halo, station);
  group.visible = false;
  return { group, core, halo, station };
}

const DAY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  varying vec2 vUv;
  void main() {
    vDir = normalize(mat3(modelMatrix) * position);
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// Lays the daytime map over the half of the globe the Sun is lighting right now.
const DAY_FRAGMENT = /* glsl */ `
  uniform vec3 uSun;
  uniform sampler2D uMap;
  varying vec3 vDir;
  varying vec2 vUv;
  void main() {
    vec3 dir = normalize(vDir);
    float sun = dot(dir, uSun);
    // Civil twilight: the Sun between the horizon and 6 degrees below it.
    float day = smoothstep(-0.105, 0.12, sun);
    float line = 1.0 - smoothstep(0.0, 0.02, abs(sun));
    vec3 color = texture2D(uMap, vUv).rgb * (0.45 + 0.4 * max(sun, 0.0));
    color = mix(color, vec3(1.0, 0.62, 0.36), line * 0.3);
    gl_FragColor = vec4(color, max(day * 0.94, line * 0.3));
  }
`;

function makeDaylight() {
  const map = new THREE.TextureLoader().load("//unpkg.com/three-globe/example/img/earth-blue-marble.jpg");
  map.anisotropy = 8;
  const material = new THREE.ShaderMaterial({
    vertexShader: DAY_VERTEX,
    fragmentShader: DAY_FRAGMENT,
    uniforms: { uSun: { value: sunVector() }, uMap: { value: map } },
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100.5, 128, 96), material);
  mesh.rotation.y = -Math.PI / 2; // puts the map's centre at longitude 0, as three-globe does
  mesh.raycast = () => {};
  return { mesh, material };
}

function sunVector(time = Date.now()) {
  const s = subsolar(new Date(time));
  return new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - s.lat), THREE.MathUtils.degToRad(s.lng));
}

type CustomDatum = { kind: "iss" } | { kind: "daylight" };
const DAYLIGHT_DATUM: CustomDatum = { kind: "daylight" };
const ISS_DATUM: CustomDatum = { kind: "iss" };

interface TrackPath {
  points: [number, number, number][];
  color: string[];
}

/** One orbit of ground track: half behind the station (dim), half ahead (bright). */
function issTrack(satrec: SatRec, now: number): TrackPath[] {
  const leg = (from: number, to: number, color: string[]): TrackPath => {
    const points: TrackPath["points"] = [];
    // Every 20 seconds: coarser steps look jagged from the chase camera.
    for (let m = from; m <= to; m += 1 / 3) {
      const p = locate(satrec, new Date(now + m * 60_000));
      if (p) points.push([p.lat, p.lng, displayAltitude(p.km)]);
    }
    return { points, color };
  };
  return [
    leg(-46, 0, ["rgba(255,122,61,0.03)", "rgba(255,122,61,0.5)"]),
    leg(0, 47, ["rgba(255,170,120,1)", "rgba(255,122,61,0.3)"]),
  ];
}

interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  up: THREE.Vector3;
}

/**
 * Chase view: behind and well above the station, so the curve of the Earth
 * stays in frame. `blend` runs 0 to 1 while the camera flies in from `start`.
 */
function followStation(view: GlobeMethods, satrec: SatRec, marker: THREE.Object3D, time: number, start: CameraPose, blend: number) {
  const ahead = locate(satrec, new Date(time + 20_000));
  if (!ahead) return;
  const here = marker.position;
  const next = view.getCoords(ahead.lat, ahead.lng, displayAltitude(ahead.km));
  const up = here.clone().normalize();
  const forward = new THREE.Vector3(next.x, next.y, next.z).sub(here).normalize();
  marker.up.copy(up);
  marker.lookAt(here.clone().add(forward));

  const size = view.renderer().getSize(new THREE.Vector2());
  const upright = size.x < size.y;
  const side = new THREE.Vector3().crossVectors(forward, up);
  const back = upright ? 1.55 : 1; // narrow screens need more room for the wings
  const position = here.clone().addScaledVector(forward, -17 * back).addScaledVector(up, 13 * back).addScaledVector(side, 7 * back);
  const target = here.clone().addScaledVector(forward, upright ? 0 : 3).addScaledVector(up, 0.5);
  if (blend < 1) {
    // Swing around the globe rather than through it.
    const from = start.position.clone().normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(from, position.clone().normalize());
    const radius = THREE.MathUtils.lerp(start.position.length(), position.length(), blend);
    position.copy(from.applyQuaternion(new THREE.Quaternion().slerp(turn, blend)).multiplyScalar(radius));
    target.lerpVectors(start.target, target, blend);
    up.lerpVectors(start.up, up, blend).normalize();
  }
  const camera = view.camera() as THREE.PerspectiveCamera;
  camera.up.copy(up);
  camera.position.copy(position);
  // On wide screens the video takes the right side, so centre the scene in what is left.
  const { x: width, y: height } = size;
  if (width >= 1024) camera.setViewOffset(width, height, width * 0.21 * blend, 0, width, height);
  else camera.setViewOffset(width, height, 0, height * 0.18 * blend, width, height);
  camera.lookAt(target);
}

/* ------------------------------------------------- fixed globe accessors */

// These must keep their identity between renders. three-globe discards and
// rebuilds a layer, textures included, whenever one of its accessors changes.
const NONE: never[] = [];
const noop = () => {};
const pathLat = (p: [number, number, number]) => p[0];
const pathLng = (p: [number, number, number]) => p[1];
const pathAlt = (p: [number, number, number]) => p[2];
const ringColor = () => (t: number) => `rgba(255,196,107,${0.7 * (1 - t)})`;
const siteLabel = (d: object) => {
  const site = d as PadSite;
  const next = site.launches[0];
  return next
    ? tip(site.name, `Next: ${next.name}`, launchClock(next, Date.now()), "Click to inspect")
    : tip(site.name, "No launch on the current manifest", "Click to inspect");
};
const satelliteLabel = (d: object) => {
  const s = d as SatDatum;
  return tip(s.name, s.group, `Altitude ${int(s.km)} km`, "Click for details and orbit");
};

/* -------------------------------------------------------------- component */

function GlobeScene({
  layers,
  autoRotate,
  resetCount,
  iss,
  satellites,
  sites,
  selectedSite,
  onSelectSite,
  zoom,
  ride,
  rideSpeed,
  selectedSatellite,
  onSelectSatellite,
  callout,
}: GlobeSceneProps) {
  const globe = useRef<GlobeMethods | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [swarm, setSwarm] = useState<SatDatum[]>([]);
  const [track, setTrack] = useState<TrackPath[]>([]);

  const issObject = useRef<ReturnType<typeof makeIss> | null>(null);
  const daylight = useRef<ReturnType<typeof makeDaylight> | null>(null);
  const riding = useRef<{ since: number; start: CameraPose } | null>(null);
  /** The ride can run faster than real time: `sim` is the station time at real time `at`. */
  const sim = useRef({ speed: 1, at: 0, time: 0 });
  const live = useRef<{ iss: IssPosition | null; satrec: SatRec | null }>({
    iss: null,
    satrec: null,
  });

  const issSatrec = useMemo(
    () => (satellites?.iss ? toSatrec(satellites.iss) : null),
    [satellites],
  );

  useEffect(() => {
    live.current = { iss, satrec: issSatrec };
  }, [iss, issSatrec]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const stationTime = useCallback(() => {
    const { speed, at, time } = sim.current;
    return speed === 1 ? Date.now() : time + (Date.now() - at) * speed;
  }, []);
  useEffect(() => {
    const now = Date.now();
    sim.current = { speed: ride ? rideSpeed : 1, at: now, time: now };
  }, [ride, rideSpeed]);

  /* SGP4 for the whole swarm every 2 s */
  useEffect(() => {
    if (!satellites || !layers.swarm || ride) return;
    // The same objects are updated in place so three-globe keeps their meshes.
    const data = satellites.satellites.flatMap<SatDatum>((tle) => {
      const satrec = toSatrec(tle);
      return satrec
        ? [{ tle, name: tle.name, group: tle.group, satrec, lat: 0, lng: 0, alt: 0, km: 0 }]
        : [];
    });
    const step = () => {
      if (document.hidden) return;
      const date = new Date();
      setSwarm(
        data.filter((d) => {
          const p = locate(d.satrec, date);
          if (!p || p.km < 80) return false; // decayed
          d.lat = p.lat;
          d.lng = p.lng;
          d.km = p.km;
          d.alt = displayAltitude(p.km);
          return true;
        }),
      );
    };
    step();
    const timer = setInterval(step, 2000);
    return () => clearInterval(timer);
  }, [satellites, layers.swarm, ride]);

  useEffect(() => {
    if (!issSatrec) return;
    const step = () => setTrack(issTrack(issSatrec, Date.now()));
    step();
    const timer = setInterval(step, 20_000);
    return () => clearInterval(timer);
  }, [issSatrec]);

  /* Per-frame motion: ISS glide + pulse */
  useEffect(() => {
    if (!ready) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let sunAt = 0;
    const loop = (t: number) => {
      frame = requestAnimationFrame(loop);
      const { iss: fix, satrec } = live.current;
      const marker = issObject.current;
      const time = stationTime();
      if (marker && globe.current) {
        // SGP4 gives a smooth position between 5 s fixes (and if that API drops out).
        const p = satrec
          ? locate(satrec, new Date(time))
          : fix && { lat: fix.latitude, lng: fix.longitude, km: fix.altitude };
        marker.group.visible = Boolean(p);
        if (p) {
          const c = globe.current.getCoords(p.lat, p.lng, displayAltitude(p.km));
          marker.group.position.set(c.x, c.y, c.z);
          const el = callout.current;
          if (el) {
            const s = globe.current.getScreenCoords(p.lat, p.lng, displayAltitude(p.km));
            el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
            // Hidden when the line of sight from the camera to the station passes through the Earth.
            const eye = globe.current.camera().position;
            const sight = marker.group.position.clone().sub(eye);
            const nearest = Math.min(1, -eye.dot(sight) / sight.lengthSq());
            el.style.opacity = sight.multiplyScalar(nearest).add(eye).length() > GLOBE_R ? "1" : "0";
          }
        }
        const chase = riding.current !== null && satrec !== null;
        marker.core.visible = marker.halo.visible = !chase;
        marker.station.visible = chase;
        if (riding.current && satrec) {
          const { since, start } = riding.current;
          const k = still ? 1 : Math.min(1, (performance.now() - since) / 1800);
          followStation(globe.current, satrec, marker.group, time, start, k * k * (3 - 2 * k));
        }
        const phase = still ? 0.4 : (t / 1600) % 1;
        marker.halo.scale.setScalar(1 + phase * 3);
        (marker.halo.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - phase);
      }
      if (daylight.current && t - sunAt > (sim.current.speed > 1 ? 50 : 30_000)) {
        sunAt = t;
        daylight.current.material.uniforms.uSun.value = sunVector(time);
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [ready, callout, stationTime]);

  const lastZoom = useRef(zoom);
  useEffect(() => {
    const steps = zoom - lastZoom.current;
    lastZoom.current = zoom;
    if (!steps || riding.current || !globe.current) return;
    const { altitude } = globe.current.pointOfView();
    globe.current.pointOfView({ altitude: Math.min(4.5, Math.max(0.5, altitude * 0.75 ** steps)) }, 350);
  }, [zoom]);

  useEffect(() => {
    if (!ready || !globe.current) return;
    const controls = globe.current.controls();
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.7;
    controls.minDistance = 130;
    controls.maxDistance = 600;
  }, [ready, autoRotate]);

  useEffect(() => {
    if (ready) globe.current?.pointOfView(HOME, resetCount ? 900 : 0);
  }, [ready, resetCount]);

  useEffect(() => {
    if (ready && selectedSite) {
      globe.current?.pointOfView({ lat: selectedSite.lat, lng: selectedSite.lng, altitude: 1.5 }, 1100);
    }
  }, [ready, selectedSite]);

  useEffect(() => {
    const view = globe.current;
    if (!ready || !view || !ride) return;
    const controls = view.controls();
    const camera = view.camera() as THREE.PerspectiveCamera;
    riding.current = {
      since: performance.now(),
      start: { position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone() },
    };
    controls.enabled = false;
    const stars = makeStars();
    view.scene().add(stars);
    return () => {
      riding.current = null;
      view.scene().remove(stars);
      stars.geometry.dispose();
      stars.material.dispose();
      camera.clearViewOffset();
      camera.up.set(0, 1, 0);
      controls.target.set(0, 0, 0);
      controls.enabled = true;
      view.pointOfView(HOME, 0);
    };
  }, [ready, ride]);

  /* Orbit of the clicked satellite, refreshed because Earth turns underneath it */
  const [loop, setLoop] = useState<TrackPath[]>([]);
  useEffect(() => {
    const satrec = selectedSatellite && toSatrec(selectedSatellite);
    if (!satrec) return;
    const step = () =>
      setLoop([{
        points: orbitLoop(satrec, Date.now()).map((p) => [p.lat, p.lng, displayAltitude(p.km)]),
        color: ["rgba(255,255,255,0.9)", "rgba(255,255,255,0.9)"],
      }]);
    step();
    // Pull back far enough to fit the whole orbit; never zoom in on the viewer.
    const view = globe.current;
    const high = Math.max(...orbitLoop(satrec, Date.now()).map((p) => displayAltitude(p.km)));
    const fit = (1 + high) * 2.5 - 1;
    if (view && view.pointOfView().altitude < fit) view.pointOfView({ altitude: fit }, 900);
    const timer = setInterval(step, 10_000);
    return () => {
      clearInterval(timer);
      setLoop([]);
    };
  }, [selectedSatellite]);

  const paths = useMemo(() => (ride ? NONE : [...(layers.iss ? track : []), ...loop]), [ride, layers.iss, track, loop]);

  const customLayer = useMemo(
    () => [...(layers.daylight ? [DAYLIGHT_DATUM] : []), ...(layers.iss ? [ISS_DATUM] : [])],
    [layers.iss, layers.daylight],
  );

  const makeCustom = useCallback((d: object) => {
    if ((d as CustomDatum).kind === "daylight") {
      daylight.current = makeDaylight();
      return daylight.current.mesh;
    }
    issObject.current = makeIss();
    return issObject.current.group;
  }, []);
  const customLabel = useCallback((d: object) => {
    if ((d as CustomDatum).kind !== "iss") return "";
    const fix = live.current.iss;
    return fix
      ? tip(
          "International Space Station",
          `${lat(fix.latitude)} ${lng(fix.longitude)}`,
          `Altitude ${fix.altitude.toFixed(0)} km`,
          `${int(fix.velocity)} km/h`,
        )
      : tip("International Space Station");
  }, []);
  const selectedId = selectedSite?.id;
  const siteColor = useCallback((d: object) => ((d as PadSite).id === selectedId ? "#FFFFFF" : "#FFC46B"), [selectedId]);
  const siteHeight = useCallback((d: object) => ((d as PadSite).id === selectedId ? 0.1 : 0.05), [selectedId]);
  const clickSite = useCallback((d: object) => onSelectSite(d as PadSite), [onSelectSite]);
  const clickSatellite = useCallback((d: object) => onSelectSatellite((d as SatDatum).tle), [onSelectSatellite]);
  const markReady = useCallback(() => {
    // The default gloss puts a sun-like glare on the night side.
    globe.current?.scene().traverse((o) => {
      const { material } = o as THREE.Mesh;
      if (material instanceof THREE.MeshPhongMaterial) material.specular.set(0);
    });
    // Let vertical swipes scroll the page on touch screens; sideways turns the globe.
    const canvas = globe.current?.renderer().domElement;
    if (canvas && matchMedia("(pointer: coarse)").matches) canvas.style.touchAction = "pan-y";
    setReady(true);
  }, []);
  const pads = layers.pads && !ride ? sites : NONE;

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden cursor-grab active:cursor-grabbing">
      {size.width > 0 && (
        <Globe
          ref={globe}
          width={size.width}
          height={size.height}
          onGlobeReady={markReady}
          enablePointerInteraction={!ride}
          backgroundColor="rgba(0,0,0,0)"
          globeImageUrl="//unpkg.com/three-globe/example/img/earth-night.jpg"
          bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
          showAtmosphere
          atmosphereColor="#5AA9FF"
          atmosphereAltitude={0.17}
          showGraticules
          /* ISS track */
          pathsData={paths}
          pathPoints="points"
          pathPointLat={pathLat}
          pathPointLng={pathLng}
          pathPointAlt={pathAlt}
          pathColor="color"
          pathStroke={1.6}
          pathTransitionDuration={0}
          /* Daylight + ISS marker */
          customLayerData={customLayer}
          customThreeObject={makeCustom}
          customThreeObjectUpdate={noop}
          customLayerLabel={customLabel}
          /* Launchpads */
          pointsData={pads}
          pointLat="lat"
          pointLng="lng"
          pointColor={siteColor}
          pointAltitude={siteHeight}
          pointRadius={0.55}
          pointsTransitionDuration={300}
          pointLabel={siteLabel}
          onPointClick={clickSite}
          ringsData={pads}
          ringLat="lat"
          ringLng="lng"
          ringColor={ringColor}
          ringMaxRadius={2.6}
          ringPropagationSpeed={1.1}
          ringRepeatPeriod={2200}
          /* Satellite swarm */
          objectsData={layers.swarm && !ride ? swarm : NONE}
          objectLat="lat"
          objectLng="lng"
          objectAltitude="alt"
          objectThreeObject={makeSatellite}
          onObjectClick={clickSatellite}
          objectLabel={satelliteLabel}
        />
      )}
    </div>
  );
}

export default memo(GlobeScene);
