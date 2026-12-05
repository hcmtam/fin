import type pg from "pg";
import { readLandGeometries } from "./land";
import type { SightingRow } from "./sources/types";

export async function loadLand(p: pg.Pool): Promise<number> {
  const geoms = readLandGeometries();
  const client = await p.connect();
  try {
    await client.query("begin");
    await client.query("delete from geo.land");
    await client.query(
      `insert into geo.land(geom)
       select ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(g), 4326)) from unnest($1::text[]) g`,
      [geoms],
    );
    await client.query("commit");
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  return geoms.length;
}

const BATCH = 1000;

async function flush(p: pg.Pool, rows: SightingRow[]) {
  const r = await p.query(
    `with input as (
       select * from unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[], $5::text[], $6::int[], $7::float8[], $8::float8[])
         as t(source, source_id, observed_at, ecotype, pod, count, lon, lat)
     ), pts as (
       select *, ST_SetSRID(ST_MakePoint(lon, lat), 4326) geom from input
     ), ok as (
       select * from pts where not exists (select 1 from geo.land l where ST_Intersects(l.geom, pts.geom))
     ), ins as (
       insert into geo.sightings(source, source_id, observed_at, ecotype, pod, count, geom)
       select source, source_id, observed_at, ecotype, pod, count, geom from ok
       on conflict (source, source_id) do update set
         observed_at = excluded.observed_at, ecotype = excluded.ecotype, pod = excluded.pod,
         count = excluded.count, geom = excluded.geom
       returning 1
     )
     select (select count(*) from pts)::int total, (select count(*) from ins)::int inserted`,
    [
      rows.map((x) => x.source),
      rows.map((x) => x.sourceId),
      rows.map((x) => x.observedAt.toISOString()),
      rows.map((x) => x.ecotype),
      rows.map((x) => x.pod),
      rows.map((x) => x.count),
      rows.map((x) => x.lon),
      rows.map((x) => x.lat),
    ],
  );
  return r.rows[0] as { total: number; inserted: number };
}

export async function loadSightings(
  p: pg.Pool,
  rows: AsyncIterable<SightingRow>,
): Promise<{ inserted: number; skippedOnLand: number }> {
  let inserted = 0;
  let skippedOnLand = 0;
  let buf: SightingRow[] = [];
  const drain = async () => {
    if (!buf.length) return;
    const r = await flush(p, buf);
    inserted += r.inserted;
    skippedOnLand += r.total - r.inserted;
    buf = [];
  };
  for await (const row of rows) {
    buf.push(row);
    if (buf.length >= BATCH) await drain();
  }
  await drain();
  return { inserted, skippedOnLand };
}
