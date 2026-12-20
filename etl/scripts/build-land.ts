// Rebuilds etl/data/land-salish.geojson from a land shapefile inside a zip, clipped in
// PostGIS (test db, scratch temp table). Reads the .shp directly (polygon records only).
//   default: Natural Earth 10m land (etl/data/ne_10m_land.zip; public domain)
//   detailed: GSHHG full-resolution land, level 1 (gshhg-shp-2.3.7.zip; LGPL), which has the Gulf Islands:
//     bun etl/scripts/build-land.ts --zip etl/data/gshhg-shp-2.3.7.zip --shp GSHHS_shp/f/GSHHS_f_L1.shp
// Both zips are gitignored.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pool } from "../src/db";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const BBOX = [-127, 37.5, -121.5, 50.5] as const;
const here = import.meta.dirname;
const tmp = mkdtempSync(join(tmpdir(), "ne-"));
try {
  const zip = resolve(arg("--zip") ?? join(here, "../data/ne_10m_land.zip"));
  const shp = arg("--shp") ?? "ne_10m_land.shp";
  // only the .shp is needed; the record bounding boxes let us skip the rest of the world
  execFileSync("unzip", ["-q", "-o", zip, shp, "-d", tmp]);
  const buf = readFileSync(join(tmp, shp));
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const wkts: string[] = [];
  let off = 100;
  while (off < buf.length) {
    const len = dv.getInt32(off + 4, false) * 2;
    const body = off + 8;
    const type = dv.getInt32(body, true);
    if (type === 5) {
      const [xmin, ymin, xmax, ymax] = [0, 1, 2, 3].map((i) => dv.getFloat64(body + 4 + i * 8, true)) as [number, number, number, number];
      if (xmax >= BBOX[0] && xmin <= BBOX[2] && ymax >= BBOX[1] && ymin <= BBOX[3]) {
        const nParts = dv.getInt32(body + 36, true);
        const nPts = dv.getInt32(body + 40, true);
        const parts = Array.from({ length: nParts }, (_, i) => dv.getInt32(body + 44 + i * 4, true));
        const ptsAt = body + 44 + nParts * 4;
        const rings: string[] = [];
        for (let i = 0; i < nParts; i++) {
          const end = i + 1 < nParts ? parts[i + 1]! : nPts;
          const pts: string[] = [];
          for (let j = parts[i]!; j < end; j++) {
            pts.push(`${dv.getFloat64(ptsAt + j * 16, true)} ${dv.getFloat64(ptsAt + j * 16 + 8, true)}`);
          }
          rings.push(`(${pts.join(",")})`);
        }
        wkts.push(`MULTILINESTRING(${rings.join(",")})`);
      }
    }
    off += 8 + len;
  }
  const p = pool(process.env.DATABASE_URL ?? "postgres://fin:fin@localhost:5441/orca");
  try {
    await p.query("create extension if not exists postgis");
    const r = await p.query(
      `select ST_AsGeoJSON(ST_Multi(ST_CollectionExtract(
                ST_Intersection(ST_BuildArea(ST_GeomFromText(w,4326)), ST_MakeEnvelope($2,$3,$4,$5,4326)),3)),5)::json g
       from unnest($1::text[]) w`,
      [wkts, ...BBOX],
    );
    const features = r.rows
      .filter((x) => x.g && x.g.coordinates.length > 0)
      .map((x) => ({ type: "Feature", properties: {}, geometry: x.g }));
    const out = join(here, "../data/land-salish.geojson");
    writeFileSync(out, JSON.stringify({ type: "FeatureCollection", features }));
    console.log(`wrote ${out}: ${features.length} features from ${wkts.length} records (${shp})`);
  } finally {
    await p.end();
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
