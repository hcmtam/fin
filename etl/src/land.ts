import { readFileSync } from "node:fs";
import { join } from "node:path";

export const LAND_PATH = join(import.meta.dirname, "../data/land-salish.geojson");

export function readLandGeometries(path = LAND_PATH): string[] {
  const fc = JSON.parse(readFileSync(path, "utf8")) as {
    features: { geometry: unknown }[];
  };
  return fc.features.map((f) => JSON.stringify(f.geometry));
}
