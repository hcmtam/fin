import type { pool as makePool } from "./db";

type Pool = ReturnType<typeof makePool>;

export async function refreshPaths(p: Pool): Promise<void> {
  await p.query("refresh materialized view geo.path_nodes");
}

export interface Crossing {
  pod: string;
  fromWeek: number;
  toWeek: number;
}

// Consecutive = adjacent weeks present in path_nodes (gaps skipped).
export async function findLandCrossings(p: Pool): Promise<Crossing[]> {
  const { rows } = await p.query(`
    with pairs as (
      select pod, week as from_week, geom a,
             lead(week) over (partition by pod order by week) to_week,
             lead(geom) over (partition by pod order by week) b
      from geo.path_nodes)
    select pod, from_week, to_week from pairs
    where to_week is not null
      and exists (select 1 from geo.land l where ST_Intersects(ST_MakeLine(a, b), l.geom))
    order by pod, from_week`);
  return rows.map((r) => ({ pod: r.pod, fromWeek: r.from_week, toWeek: r.to_week }));
}
