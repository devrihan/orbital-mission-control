import { Body, GeoMoon, HelioVector, JupiterMoons, RotateVector, RotationAxis, Rotation_EQJ_ECL, Vector as AstroVector } from "astronomy-engine";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BODIES, TEXTURES, type BodyId, type BodyInfo } from "./solarBodies";

/**
 * Interactive solar system. Directions, axial tilts, rotation and moons are
 * computed for the shown date; sizes and distances are compressed so that
 * everything fits, because at true scale the planets would be invisible.
 */

const DAY = 86_400_000;
const EARTH_R = 6371;
const SUN_SIZE = 6;
const RING = { inner: 1.24, outer: 2.33 };

const orbitRadius = (au: number) => 22 * au ** 0.55;
const bodySize = (km: number) => 0.95 * Math.sqrt(km / EARTH_R);

/* ------------------------------------------------------------ coordinates */

const TO_ECLIPTIC = Rotation_EQJ_ECL();
/** J2000 equatorial to scene axes: ecliptic plane flat, its north up. */
function toScene(v: AstroVector): THREE.Vector3 {
  const e = RotateVector(TO_ECLIPTIC, v);
  return new THREE.Vector3(e.x, e.z, -e.y);
}
function sky(raDeg: number, decDeg: number, t: AstroVector["t"]): THREE.Vector3 {
  const ra = THREE.MathUtils.degToRad(raDeg);
  const dec = THREE.MathUtils.degToRad(decDeg);
  return toScene(new AstroVector(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec), t));
}
/** Orientation that puts a map's centre on `x` and its top on `y`. */
const basis = (x: THREE.Vector3, y: THREE.Vector3) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));

/* ---------------------------------------------------------------- shaders */

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const OUTPUT = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;

// The Sun sits at the origin, so the light direction is simply back towards it.
const PLANET_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap, uNight, uClouds, uRing;
  uniform vec3 uTint, uAir, uCentre, uPole;
  uniform float uHasMap, uHasNight, uHasRing, uSoft, uSize, uTime;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec3 N = normalize(vNormalW);
    vec3 L = normalize(-vWorld);
    vec3 V = normalize(cameraPosition - vWorld);
    float sun = dot(N, L);
    float day = smoothstep(-uSoft, 1.0, sun) * mix(1.0, smoothstep(-uSoft, uSoft + 0.02, sun), 0.6);
    vec3 surface = mix(uTint, texture2D(uMap, vUv).rgb, uHasMap);
    if (uHasNight > 0.5) {
      float cloud = texture2D(uClouds, vec2(vUv.x + uTime * 0.0006, vUv.y)).r;
      float water = smoothstep(0.02, 0.16, surface.b - surface.r);
      surface = mix(surface, vec3(0.95), cloud * 0.85);
      vec3 H = normalize(L + V);
      surface += vec3(1.0, 0.9, 0.75) * pow(max(dot(N, H), 0.0), 160.0) * water * (1.0 - cloud) * 0.45;
      vec3 lights = texture2D(uNight, vUv).rgb * vec3(1.0, 0.82, 0.55);
      surface = surface * (day * 1.3 + 0.006) + lights * (1.0 - smoothstep(-0.18, 0.06, sun)) * (1.0 - cloud * 0.7) * 1.6;
    } else {
      if (uHasRing > 0.5) {
        float along = dot(L, uPole);
        float t = dot(uCentre - vWorld, uPole) / (abs(along) < 1e-4 ? 1e-4 : along);
        float r = length(vWorld + L * t - uCentre) / uSize;
        if (t > 0.0 && r > ${RING.inner} && r < ${RING.outer}) {
          day *= 1.0 - 0.75 * texture2D(uRing, vec2((r - ${RING.inner}) / ${(RING.outer - RING.inner).toFixed(4)}, 0.5)).a;
        }
      }
      surface *= day * 1.3 + 0.006;
    }
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    surface += uAir * rim * smoothstep(-0.2, 0.6, sun) * 0.75;
    gl_FragColor = vec4(surface, 1.0);
    ${OUTPUT}
  }
`;
const AIR_FRAGMENT = /* glsl */ `
  uniform vec3 uAir;
  uniform float uEdge;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec3 N = normalize(vNormalW);
    float depth = clamp(-dot(N, normalize(cameraPosition - vWorld)) / uEdge, 0.0, 1.0);
    float lit = smoothstep(-0.35, 0.5, dot(N, normalize(-vWorld)));
    gl_FragColor = vec4(uAir, pow(depth, 2.6) * lit * 0.9);
    ${OUTPUT}
  }
`;
const RING_FRAGMENT = /* glsl */ `
  uniform sampler2D uRing;
  uniform vec3 uCentre;
  uniform float uSize, uReady;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec3 out3 = vWorld - uCentre;
    float r = length(out3) / uSize;
    vec4 band = texture2D(uRing, vec2((r - ${RING.inner}) / ${(RING.outer - RING.inner).toFixed(4)}, 0.5));
    vec3 L = normalize(-vWorld);
    vec3 V = normalize(cameraPosition - vWorld);
    // Saturn's shadow across the rings.
    float behind = dot(out3, L);
    float miss = length(out3 - L * behind) / uSize;
    float shade = behind < 0.0 ? smoothstep(0.96, 1.02, miss) : 1.0;
    // Dimmer when seen from the side the Sun is not lighting.
    float side = dot(vNormalW, L) * dot(vNormalW, V) > 0.0 ? 1.0 : 0.45;
    gl_FragColor = vec4(band.rgb * vec3(1.0, 0.95, 0.86) * 1.5 * side * (0.04 + shade), band.a * uReady);
    ${OUTPUT}
  }
`;
const SUN_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime, uHasMap;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec2 drift = vec2(sin(vUv.y * 40.0 + uTime * 0.25), cos(vUv.x * 50.0 + uTime * 0.2)) * 0.0022;
    vec3 a = texture2D(uMap, vUv + drift).rgb;
    vec3 b = texture2D(uMap, vUv * vec2(1.0, 1.0) - drift * 1.7).rgb;
    vec3 c = mix(vec3(1.0, 0.55, 0.15), (a + b) * 0.5, uHasMap);
    float facing = max(dot(normalize(vNormalW), normalize(cameraPosition - vWorld)), 0.0);
    c = c * (1.1 + 1.5 * pow(facing, 0.7)) + vec3(1.0, 0.4, 0.08) * pow(1.0 - facing, 2.5) * 1.6;
    gl_FragColor = vec4(c, 1.0);
    ${OUTPUT}
  }
`;
const ORBIT_VERTEX = /* glsl */ `
  attribute float aPhase;
  varying float vPhase;
  void main() {
    vPhase = aPhase;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// Brightest just behind the planet and fading back along the path it came from.
const ORBIT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uNow, uOpacity;
  varying float vPhase;
  void main() {
    float age = fract(uNow - vPhase);
    gl_FragColor = vec4(uColor, uOpacity * (0.16 + 0.75 * pow(1.0 - age, 4.0)));
    #include <colorspace_fragment>
  }
`;
const BELT_VERTEX = /* glsl */ `
  attribute vec4 aRock; // distance, starting angle, height, size
  attribute float aRate;
  uniform float uDays, uPixels;
  varying float vShade;
  void main() {
    float angle = aRock.y + aRate * uDays;
    vec4 view = modelViewMatrix * vec4(cos(angle) * aRock.x, aRock.z, -sin(angle) * aRock.x, 1.0);
    vShade = 0.35 + 0.65 * fract(aRock.w * 7.31);
    gl_PointSize = clamp(aRock.w * uPixels / -view.z, 1.0, 2.6);
    gl_Position = projectionMatrix * view;
  }
`;
const BELT_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying float vShade;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(vec3(0.62, 0.55, 0.48) * vShade, uOpacity);
  }
`;

/* ------------------------------------------------------------------ scene */

interface Planet {
  info: BodyInfo;
  size: number;
  group: THREE.Group;
  globe: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  hit: THREE.Mesh;
  label: HTMLButtonElement;
  orbit?: THREE.LineLoop<THREE.BufferGeometry, THREE.ShaderMaterial>;
  orbitStart: number;
  /** Shown rotation in radians, and the true rate in radians per day. */
  spin: number;
  rate: number;
}

export interface SolarScene {
  select(id: BodyId | null): void;
  /** Simulated seconds per real second; 1 also returns to the present. */
  setSpeed(speed: number): void;
  setGuides(on: boolean): void;
  dispose(): void;
}

export interface SolarSceneOptions {
  onSelect(id: BodyId): void;
  onTick(time: number): void;
  onProblem(): void;
  onLoaded(): void;
}

export function createSolarScene(host: HTMLElement, options: SolarSceneOptions): SolarScene {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.style.cssText = "display:block;touch-action:none";
  const labels = document.createElement("div");
  labels.className = "pointer-events-none absolute inset-0 overflow-hidden";
  host.append(renderer.domElement, labels);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 4000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.5;
  controls.enablePan = false;

  const manager = new THREE.LoadingManager(options.onLoaded, undefined, options.onProblem);
  const loader = new THREE.TextureLoader(manager);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  const textures: THREE.Texture[] = [blank];
  const load = (url: string, done: (t: THREE.Texture) => void) =>
    textures.push(
      loader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = maxAniso;
        done(t);
      }),
    );

  const start = Date.now();
  const clock = { speed: 1, time: start };
  const t0 = HelioVector(Body.Earth, new Date(start)).t;

  /* Milky Way, turned to where it really lies against the planets */
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(2000, 48, 32),
    new THREE.MeshBasicMaterial({ color: "#000", side: THREE.BackSide, depthWrite: false }),
  );
  const galacticNorth = sky(192.859, 27.128, t0).normalize();
  const galacticCentre = sky(266.405, -28.936, t0);
  galacticCentre.addScaledVector(galacticNorth, -galacticCentre.dot(galacticNorth)).normalize();
  backdrop.quaternion.copy(basis(galacticCentre, galacticNorth));
  scene.add(backdrop);
  load(TEXTURES.milkyWay, (t) => {
    backdrop.material.map = t;
    backdrop.material.color.setScalar(1.5);
    backdrop.material.needsUpdate = true;
  });

  /* Sun */
  const sunUniforms = { uMap: { value: blank as THREE.Texture }, uTime: { value: 0 }, uHasMap: { value: 0 } };
  load(TEXTURES.Sun, (t) => {
    sunUniforms.uMap.value = t;
    sunUniforms.uHasMap.value = 1;
  });
  const glowMap = radialGlow();
  textures.push(glowMap);
  for (const [scale, opacity] of [[SUN_SIZE * 5, 0.85], [SUN_SIZE * 14, 0.15]]) {
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }),
    );
    glow.scale.setScalar(scale);
    scene.add(glow);
  }

  /* Planets */
  const sphere = new THREE.SphereGeometry(1, 96, 64);
  const planets = BODIES.map((info): Planet => {
    const isSun = info.id === "Sun";
    const size = isSun ? SUN_SIZE : bodySize(info.radius);
    const group = new THREE.Group();
    const material = isSun
      ? new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: SUN_FRAGMENT, uniforms: sunUniforms })
      : new THREE.ShaderMaterial({
          vertexShader: VERTEX,
          fragmentShader: PLANET_FRAGMENT,
          uniforms: {
            uMap: { value: blank }, uNight: { value: blank }, uClouds: { value: blank }, uRing: { value: blank },
            uTint: { value: new THREE.Color(info.color) },
            uAir: { value: new THREE.Color(info.air ?? "#000") },
            uCentre: { value: new THREE.Vector3() },
            uPole: { value: new THREE.Vector3(0, 1, 0) },
            uHasMap: { value: 0 }, uHasNight: { value: 0 }, uHasRing: { value: 0 },
            uSoft: { value: info.air ? 0.1 : 0.01 },
            uSize: { value: size },
            uTime: { value: 0 },
          },
        });
    const globe = new THREE.Mesh(sphere, material);
    globe.scale.setScalar(size);
    group.add(globe);
    if (!isSun) {
      load(TEXTURES[info.id], (t) => {
        material.uniforms.uMap.value = t;
        material.uniforms.uHasMap.value = 1;
      });
    }
    if (info.air) {
      const reach = info.id === "Earth" || info.id === "Venus" ? 1.045 : 1.025;
      const air = new THREE.Mesh(
        sphere,
        new THREE.ShaderMaterial({
          vertexShader: VERTEX,
          fragmentShader: AIR_FRAGMENT,
          uniforms: { uAir: { value: new THREE.Color(info.air) }, uEdge: { value: Math.sqrt(1 - 1 / reach ** 2) } },
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      air.scale.setScalar(size * reach);
      group.add(air);
    }
    const hit = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.id = info.id;
    group.add(hit);

    const label = document.createElement("button");
    label.type = "button";
    label.tabIndex = -1; // the picker below the scene is the keyboard route
    label.setAttribute("aria-hidden", "true");
    label.className = "pointer-events-auto absolute left-0 top-0 rounded-full px-2 py-0.5 text-sm text-neutral-200 [text-shadow:0_0_6px_#000] hover:bg-white hover:text-black hover:[text-shadow:none]";
    label.textContent = info.id;
    label.addEventListener("click", () => options.onSelect(info.id));
    labels.append(label);

    let orbit: Planet["orbit"];
    if (!isSun) {
      const n = 360;
      const points = new Float32Array(n * 3);
      const phase = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        placeOf(info.id, new Date(start + (i / n) * info.year * DAY)).toArray(points, i * 3);
        phase[i] = i / n;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(points, 3));
      geometry.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
      orbit = new THREE.LineLoop(
        geometry,
        new THREE.ShaderMaterial({
          vertexShader: ORBIT_VERTEX,
          fragmentShader: ORBIT_FRAGMENT,
          uniforms: { uColor: { value: new THREE.Color(info.color) }, uNow: { value: 0 }, uOpacity: { value: 1 } },
          transparent: true,
          depthWrite: false,
        }),
      );
      scene.add(orbit);
    }
    scene.add(group);
    const a = RotationAxis(Body[info.id], new Date(start)).spin;
    const b = RotationAxis(Body[info.id], new Date(start + DAY / 100)).spin;
    const turn = ((((b - a) % 360) + 540) % 360) - 180;
    return { info, size, group, globe, hit, label, orbit, orbitStart: start, spin: 0, rate: THREE.MathUtils.degToRad(turn * 100) };
  });
  const byId = (id: BodyId) => planets.find((p) => p.info.id === id)!;
  const earth = byId("Earth");
  const jupiter = byId("Jupiter");
  const saturn = byId("Saturn");

  load(TEXTURES.earthNight, (t) => {
    earth.globe.material.uniforms.uNight.value = t;
    if (earth.globe.material.uniforms.uClouds.value !== blank) earth.globe.material.uniforms.uHasNight.value = 1;
  });
  load(TEXTURES.earthClouds, (t) => {
    earth.globe.material.uniforms.uClouds.value = t;
    if (earth.globe.material.uniforms.uNight.value !== blank) earth.globe.material.uniforms.uHasNight.value = 1;
  });

  /* Saturn's rings */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(RING.inner, RING.outer, 160, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: RING_FRAGMENT,
      uniforms: { uRing: { value: blank }, uCentre: saturn.globe.material.uniforms.uCentre, uSize: { value: saturn.size }, uReady: { value: 0 } },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
  );
  ring.scale.setScalar(saturn.size);
  saturn.group.add(ring);
  load(TEXTURES.saturnRing, (t) => {
    ring.material.uniforms.uRing.value = t;
    ring.material.uniforms.uReady.value = 1;
    saturn.globe.material.uniforms.uRing.value = t;
    saturn.globe.material.uniforms.uHasRing.value = 1;
  });

  /* Our Moon and Jupiter's four large ones */
  const makeMoon = (parent: Planet, size: number, tint: string) => {
    const material = earth.globe.material.clone();
    material.uniforms.uTint.value = new THREE.Color(tint);
    material.uniforms.uAir.value = new THREE.Color("#000");
    material.uniforms.uSoft.value = 0.01;
    material.uniforms.uHasNight.value = 0;
    const mesh = new THREE.Mesh(sphere, material);
    mesh.scale.setScalar(size);
    parent.group.add(mesh);
    return mesh;
  };
  const moon = makeMoon(earth, 0.26, "#BDB8B0");
  load(TEXTURES.moon, (t) => {
    moon.material.uniforms.uMap.value = t;
    moon.material.uniforms.uHasMap.value = 1;
  });
  const galilean = [
    { key: "io", mesh: makeMoon(jupiter, 0.13, "#E8D26A") },
    { key: "europa", mesh: makeMoon(jupiter, 0.11, "#D8CFC0") },
    { key: "ganymede", mesh: makeMoon(jupiter, 0.18, "#A79C8E") },
    { key: "callisto", mesh: makeMoon(jupiter, 0.17, "#7D746A") },
  ] as const;

  /* Asteroid belt: the region is real, the individual rocks are not */
  const rocks = 7000;
  const rock = new Float32Array(rocks * 4);
  const rates = new Float32Array(rocks);
  for (let i = 0; i < rocks; i++) {
    const au = 2.7 + (Math.random() + Math.random() + Math.random() - 1.5) * 0.45;
    const r = orbitRadius(au);
    rock.set([r, Math.random() * Math.PI * 2, (Math.random() + Math.random() - 1) * r * 0.11, 0.04 + Math.random() ** 4 * 0.16], i * 4);
    rates[i] = (2 * Math.PI) / (365.25 * au ** 1.5);
  }
  const beltGeometry = new THREE.BufferGeometry();
  beltGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(rocks * 3), 3));
  beltGeometry.setAttribute("aRock", new THREE.BufferAttribute(rock, 4));
  beltGeometry.setAttribute("aRate", new THREE.BufferAttribute(rates, 1));
  const belt = new THREE.Points(
    beltGeometry,
    new THREE.ShaderMaterial({
      vertexShader: BELT_VERTEX,
      fragmentShader: BELT_FRAGMENT,
      uniforms: { uDays: { value: 0 }, uOpacity: { value: 0.8 }, uPixels: { value: 800 } },
      transparent: true,
      depthWrite: false,
    }),
  );
  belt.frustumCulled = false;
  scene.add(belt);

  /* Move everything to the simulated date */
  const update = (dt: number) => {
    const date = new Date(clock.time);
    for (const p of planets) {
      const { id } = p.info;
      if (id !== "Sun") p.group.position.copy(placeOf(id, date));
      const axis = RotationAxis(Body[id], date);
      const pole = toScene(axis.north).normalize();
      // At high speed true rotation would be a blur, so it is capped.
      if (clock.speed === 1) p.spin = THREE.MathUtils.degToRad(axis.spin % 360);
      else p.spin += Math.sign(p.rate) * Math.min((Math.abs(p.rate) * dt * clock.speed) / 86_400, 0.3 * dt);
      const node = sky(axis.ra * 15 + 90, 0, axis.north.t).normalize();
      const meridian = node.applyAxisAngle(pole, p.spin);
      p.globe.quaternion.copy(basis(meridian, pole));
      const u = p.globe.material.uniforms;
      if (u.uCentre) {
        u.uCentre.value.copy(p.group.position);
        u.uPole.value.copy(pole);
      }
      if (p === saturn) ring.quaternion.copy(p.globe.quaternion);
      if (p.orbit) p.orbit.material.uniforms.uNow.value = ((clock.time - p.orbitStart) / (p.info.year * DAY)) % 1;
    }
    const slow = clock.speed < 20 * 86_400;
    moon.visible = slow;
    for (const g of galilean) g.mesh.visible = slow;
    if (slow) {
      const toMoon = toScene(GeoMoon(date)).normalize();
      moon.position.copy(toMoon).multiplyScalar(earth.size * 3.1);
      // The same face always points at Earth.
      const up = new THREE.Vector3(0, 1, 0);
      const inward = toMoon.negate();
      moon.quaternion.copy(basis(inward, up.addScaledVector(inward, -inward.y).normalize()));
      const moons = JupiterMoons(date);
      for (const g of galilean) {
        const s = moons[g.key];
        const v = toScene(new AstroVector(s.x, s.y, s.z, s.t));
        const radii = (v.length() * 149_597_870.7) / jupiter.info.radius;
        g.mesh.position.copy(v.normalize().multiplyScalar(jupiter.size * (0.9 + 0.42 * Math.sqrt(radii))));
      }
    }
    belt.material.uniforms.uDays.value = (clock.time - start) / DAY;
  };
  update(0);

  /* Camera */
  const HOME = new THREE.Vector3(38, 50, 108);
  /** Upright screens see less to the sides, so stand farther back. */
  const portrait = () => host.clientWidth < host.clientHeight * 0.8;
  const homeView = () => (portrait() ? new THREE.Vector3(30, 92, 168) : HOME.clone());
  let selected: Planet | null = null;
  let shift = 0;
  let lift = 0;
  let width = 1;
  let height = 1;
  let flight: { since: number; ms: number; from: THREE.Vector3; fromTarget: THREE.Vector3; offset: THREE.Vector3 } | null = null;
  const anchor = new THREE.Vector3();
  const lastAnchor = new THREE.Vector3();
  const anchorNow = (out: THREE.Vector3) => (selected ? out.copy(selected.group.position) : out.set(0, 0, 0));
  const fly = (offset: THREE.Vector3, ms: number) => {
    flight = { since: performance.now(), ms: still ? 1 : ms, from: camera.position.clone(), fromTarget: controls.target.clone(), offset };
    controls.enabled = false;
  };
  camera.position.set(90, 190, 330);
  fly(homeView(), 3200);

  const select = (id: BodyId | null) => {
    selected = id ? byId(id) : null;
    if (!selected) {
      fly(homeView(), 2000);
      return;
    }
    const reach = selected.size * (id === "Saturn" ? 8 : id === "Sun" ? 4.2 : 4.8) * (portrait() ? 1.75 : 1);
    // Arrive over the sunlit side, a little off-centre so the shadow line shows.
    const toSun = id === "Sun" ? camera.position.clone().setY(0).normalize() : selected.group.position.clone().negate().normalize();
    toSun.applyAxisAngle(new THREE.Vector3(0, 1, 0), id === "Sun" ? 0 : -0.85);
    toSun.y += id === "Saturn" ? 0.38 : 0.18;
    fly(toSun.normalize().multiplyScalar(reach), 2200);
  };

  /* Pointer */
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pick = (e: PointerEvent): BodyId | null => {
    const box = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(pointer, camera);
    const found = ray.intersectObjects(planets.map((p) => p.hit), false)[0];
    return found ? (found.object.userData.id as BodyId) : null;
  };
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const id = pick(e);
    if (id && id !== selected?.info.id) options.onSelect(id);
  };
  const onMove = (e: PointerEvent) => {
    if (e.buttons) return;
    renderer.domElement.style.cursor = pick(e) ? "pointer" : "grab";
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  renderer.domElement.addEventListener("pointermove", onMove);

  const resize = new ResizeObserver(([entry]) => {
    width = Math.max(1, Math.floor(entry.contentRect.width));
    height = Math.max(1, Math.floor(entry.contentRect.height));
    renderer.setSize(width, height);
    belt.material.uniforms.uPixels.value = height * renderer.getPixelRatio();
  });
  resize.observe(host);

  /* Frame */
  let frame = 0;
  let last = performance.now();
  let lastUpdate = 0;
  let lastTick = 0;
  const p2 = new THREE.Vector3();
  const placed: { x: number; y: number; half: number }[] = [];
  // The Sun needs its name least, so it is the first to give way.
  const labelOrder = [...planets.slice(1), planets[0]];
  const loop = () => {
    frame = requestAnimationFrame(loop);
    const t = performance.now();
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    clock.time = clock.speed === 1 ? Date.now() : clock.time + dt * 1000 * clock.speed;
    if (clock.speed !== 1 || t - lastUpdate > 500) {
      lastUpdate = t;
      update(dt);
    }
    if (!still) {
      sunUniforms.uTime.value = t / 1000;
      earth.globe.material.uniforms.uTime.value = t / 1000;
    }

    anchorNow(anchor);
    if (flight) {
      const k = Math.min(1, (t - flight.since) / flight.ms);
      const e = k * k * k * (k * (6 * k - 15) + 10);
      const end = anchor.clone().add(flight.offset);
      camera.position.lerpVectors(flight.from, end, e);
      // Arc over the plane so the path does not cut through the Sun.
      camera.position.y += Math.sin(Math.PI * e) * flight.from.distanceTo(end) * 0.12;
      controls.target.lerpVectors(flight.fromTarget, anchor, e);
      camera.lookAt(controls.target);
      if (k === 1) {
        flight = null;
        controls.enabled = true;
        controls.minDistance = selected ? selected.size * 1.5 : 10;
        controls.maxDistance = selected ? selected.size * 40 : 420;
      }
    } else {
      p2.subVectors(anchor, lastAnchor);
      camera.position.add(p2);
      controls.target.add(p2);
      controls.update();
    }
    lastAnchor.copy(anchor);

    // Make room for the details panel on wide screens.
    shift += ((selected && width >= 1024 ? 0.13 : 0) - shift) * (still ? 1 : 1 - Math.exp(-dt * 4));
    // On phones the details sit at the bottom, so raise the planet above them.
    lift += ((width >= 1024 ? 0 : selected ? 0.2 : 0.05) - lift) * (still ? 1 : 1 - Math.exp(-dt * 4));
    camera.aspect = width / height;
    camera.setViewOffset(width, height, width * shift, height * lift, width, height);
    camera.updateMatrixWorld();
    backdrop.position.copy(camera.position);

    const perUnit = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    placed.length = 0;
    for (const p of labelOrder) {
      const distance = p.group.position.distanceTo(camera.position);
      // Never harder to hit than a 14 px circle.
      p.hit.scale.setScalar(Math.max(p.size, (14 * distance) / perUnit));
      p2.copy(p.group.position).project(camera);
      let shown = guides && p !== selected && p2.z < 1 && Math.abs(p2.x) < 1.05 && Math.abs(p2.y) < 1.05;
      const x = ((p2.x + 1) / 2) * width;
      const y = ((1 - p2.y) / 2) * height + (p.size / distance) * perUnit + 6;
      if (shown) {
        // Drop a name rather than print it over another one.
        const half = p.info.id.length * 4.5 + 6;
        shown = placed.every((o) => Math.abs(o.x - x) > o.half + half || Math.abs(o.y - y) > 20);
        if (shown) placed.push({ x, y, half });
      }
      p.label.style.display = shown ? "" : "none";
      if (shown) {
        p.label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
      }
      if (p.orbit) p.orbit.material.uniforms.uOpacity.value = selected ? 0.45 : 1;
    }
    // Up close, loose rocks in front of a planet read as specks of dirt.
    const rocksShown = belt.material.uniforms.uOpacity;
    rocksShown.value += ((selected ? 0 : 0.8) - rocksShown.value) * Math.min(1, dt * 3);
    renderer.render(scene, camera);
    if (t - lastTick > 250) {
      lastTick = t;
      options.onTick(clock.time);
    }
  };
  let guides = true;
  frame = requestAnimationFrame(loop);

  return {
    select,
    setSpeed(speed) {
      clock.speed = speed;
      if (speed === 1) {
        clock.time = Date.now();
        update(0);
      }
    },
    setGuides(on) {
      guides = on;
      for (const p of planets) if (p.orbit) p.orbit.visible = on;
    },
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const { geometry, material } = o as THREE.Mesh;
        geometry?.dispose();
        if (material) for (const m of [material].flat()) m.dispose();
      });
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      labels.remove();
    },
  };
}

function placeOf(id: BodyId, date: Date): THREE.Vector3 {
  const v = toScene(HelioVector(Body[id], date));
  const au = v.length();
  return v.multiplyScalar(orbitRadius(au) / au);
}

function radialGlow(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,236,200,1)");
    g.addColorStop(0.38, "rgba(255,190,100,0.55)");
    g.addColorStop(0.55, "rgba(255,130,45,0.2)");
    g.addColorStop(0.78, "rgba(255,90,20,0.05)");
    g.addColorStop(1, "rgba(255,80,10,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
