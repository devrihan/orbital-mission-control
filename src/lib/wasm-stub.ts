/** Stands in for satellite.js's optional WASM builds; see next.config.ts. */
export default function unavailable(): never {
  throw new Error("satellite.js WASM is not bundled in this app");
}
