import type pg from "pg";
import { readLandGeometries } from "./land";
import { buildGrid, dilate, markEdges, polygonsOf, routeTrack, smoothTrack, type Grid, type WeekNode } from "./route";

// The Salish Sea at ~0.7 km cells; the land file stops at 50.5 N.
const BOX = { minLon: -125.5, maxLon: -122, minLat: 47, maxLat: 50.5 };
const D_LON = 0.01;
const D_LAT = 0.0067;

/**
 * A grid with land grown by a cell (keeps routes off the shore), then a finer one for narrow channels,
 * where any cell a land edge crosses is land too (so routes can't clip thin points between cell centres).
 */
export function salishGrids(): Grid[] {
  const geoms = readLandGeometries().map((g) => JSON.parse(g) as { type: string; coordinates: unknown });
  const polys = polygonsOf(geoms);
  // the finer grid is twice as fine, so narrow channels stay open without cutting corners
  return [dilate(buildGrid(polys, BOX, D_LON, D_LAT)), markEdges(buildGrid(polys, BOX, D_LON / 2, D_LAT / 2), polys)];
}

/**
 * Rebuilds the GBIF track ('G') from geo.gbif_nodes, routed through water with its corners rounded
 * (checked against the finest grid). Returns its point count.
 */
export async function refreshTrack(p: pg.Pool, grids: Grid[] = salishGrids()): Promise<number> {
  const { rows } = await p.query(
    "select week, n, ST_X(geom) lon, ST_Y(geom) lat from geo.gbif_nodes order by week",
  );
  const pts = smoothTrack(grids.at(-1)!, routeTrack(grids, rows as WeekNode[]));
  const client = await p.connect();
  try {
    await client.query("begin");
    await client.query("delete from geo.track_nodes where track = 'G'");
    if (pts.length > 1) {
      await client.query(
        `insert into geo.track_nodes(track, seq, week, n, inferred, geom)
         select 'G', s, w, n, i, ST_SetSRID(ST_MakePoint(x, y), 4326)
         from unnest($1::int[], $2::float8[], $3::int[], $4::bool[], $5::float8[], $6::float8[]) t(s, w, n, i, x, y)`,
        [pts.map((_, k) => k), pts.map((q) => q.week), pts.map((q) => q.n), pts.map((q) => q.inferred), pts.map((q) => q.lon), pts.map((q) => q.lat)],
      );
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  return pts.length > 1 ? pts.length : 0;
}

/** Hops of the stored track that still cross land polygons (should be none). */
export async function trackLandCrossings(p: pg.Pool): Promise<number> {
  const { rows } = await p.query(`
    with pairs as (
      select geom a, lead(geom) over (order by seq) b from geo.track_nodes where track = 'G')
    select count(*)::int c from pairs
    where b is not null and exists (select 1 from geo.land l where ST_Intersects(ST_MakeLine(a, b), l.geom))`);
  return rows[0].c as number;
}
