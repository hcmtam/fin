import { afterAll, beforeAll, expect, test } from "vitest";
import { pool } from "../src/db";
import { loadLand, loadSightings } from "../src/load";
import { migrate } from "../src/migrate";
import { findLandCrossings, refreshPaths } from "../src/paths";
import { mockAdapter } from "../src/sources/mock";

const p = pool("postgres://fin:fin@localhost:5441/orca");
beforeAll(async () => {
  await p.query("drop schema if exists geo cascade");
  await migrate(p);
});
afterAll(() => p.end());

async function seedK(id: string, date: string, x: number, y: number) {
  await p.query(
    `insert into geo.sightings (source, source_id, observed_at, ecotype, pod, count, geom)
     values ('test', $1, $2, 'SRKW', 'K', 1, ST_SetSRID(ST_MakePoint($3, $4), 4326))`,
    [id, date, x, y],
  );
}

async function seed(id: string, date: string, lon: number, lat: number) {
  await p.query(
    `insert into geo.sightings (source, source_id, observed_at, ecotype, pod, count, geom)
     values ('test', $1, $2, 'SRKW', 'J', 1, ST_SetSRID(ST_MakePoint($3, $4), 4326))`,
    [id, date, lon, lat],
  );
}

test("path_nodes keeps weeks with >=3 sightings and picks the medoid", async () => {
  // 2021-03-08..14 = ISO week 10; the medoid is the point nearest the centroid.
  const w10: [number, number][] = [[-123, 48], [-123.01, 48], [-123.02, 48], [-122, 49]];
  for (const [i, [x, y]] of w10.entries()) await seed(`w10-${i}`, "2021-03-10T12:00:00Z", x, y);
  for (let i = 0; i < 2; i++) await seed(`w11-${i}`, "2021-03-17T12:00:00Z", -123, 48.1);
  for (let i = 0; i < 3; i++) await seed(`w12-${i}`, "2021-03-24T12:00:00Z", -123, 48.2);
  await refreshPaths(p);
  const { rows } = await p.query(
    "select week, n::int n, ST_X(geom) x, ST_Y(geom) y from geo.path_nodes where pod = 'J' order by week",
  );
  expect(rows.map((r) => r.week)).toEqual([10, 12]);
  expect(rows[0].n).toBe(4);
  expect([rows[0].x, rows[0].y]).toEqual([-123, 48]);
});

test("full mock load has no land crossings", async () => {
  await p.query("truncate geo.sightings");
  await loadLand(p);
  await loadSightings(p, mockAdapter().fetch({ from: new Date("2019-01-01T00:00:00Z"), to: new Date("2025-01-01T00:00:00Z") }));
  await refreshPaths(p);
  // Guard against a vacuous pass: every pod must have a real path and land must be loaded.
  expect((await p.query("select count(*)::int n from geo.land")).rows[0].n).toBeGreaterThan(0);
  for (const pod of ["J", "K", "L"]) {
    const n = (await p.query("select count(*)::int n from geo.path_nodes where pod = $1", [pod])).rows[0].n;
    expect(n).toBeGreaterThan(20);
  }
  expect(await findLandCrossings(p)).toEqual([]);
});

test("findLandCrossings flags a chord between two water nodes that cuts across an island", async () => {
  await p.query("truncate geo.sightings");
  await loadLand(p);
  // Pod K week 20 west of Whidbey Island, week 21 east of it; both endpoints are in water.
  const W: [number, number] = [-122.9, 48.2];
  const E: [number, number] = [-122.4, 48.2];
  const onLand = async ([x, y]: [number, number]) =>
    (await p.query(
      "select exists(select 1 from geo.land where ST_Intersects(geom, ST_SetSRID(ST_MakePoint($1,$2),4326))) v",
      [x, y],
    )).rows[0].v as boolean;
  expect(await onLand(W)).toBe(false);
  expect(await onLand(E)).toBe(false);
  const crosses = (
    await p.query(
      `select exists(select 1 from geo.land where ST_Intersects(geom, ST_MakeLine(
         ST_SetSRID(ST_MakePoint($1,$2),4326), ST_SetSRID(ST_MakePoint($3,$4),4326)))) v`,
      [...W, ...E],
    )
  ).rows[0].v as boolean;
  expect(crosses).toBe(true);
  for (let i = 0; i < 3; i++) await seedK(`w${i}`, "2021-05-19T12:00:00Z", ...W); // ISO week 20
  for (let i = 0; i < 3; i++) await seedK(`e${i}`, "2021-05-26T12:00:00Z", ...E); // ISO week 21
  await refreshPaths(p);
  expect(await findLandCrossings(p)).toEqual([{ pod: "K", fromWeek: 20, toWeek: 21 }]);
});

test("findLandCrossings also flags a node that sits on land", async () => {
  await p.query("truncate geo.sightings");
  await loadLand(p);
  // Week 20 node on a land polygon, week 21 node in the open Pacific: the segment must cross land.
  const land = (await p.query(
    "select ST_X(pt) x, ST_Y(pt) y from (select ST_PointOnSurface(geom) pt from geo.land order by ST_Area(geom) desc limit 1) t",
  )).rows[0];
  const ins = (id: string, date: string, x: number, y: number) =>
    p.query(
      `insert into geo.sightings (source, source_id, observed_at, ecotype, pod, count, geom)
       values ('test', $1, $2, 'SRKW', 'K', 1, ST_SetSRID(ST_MakePoint($3, $4), 4326))`,
      [id, date, x, y],
    );
  for (let i = 0; i < 3; i++) await ins(`a${i}`, "2021-05-19T12:00:00Z", land.x, land.y); // ISO week 20
  for (let i = 0; i < 3; i++) await ins(`b${i}`, "2021-05-26T12:00:00Z", -130, 48); // ISO week 21
  await refreshPaths(p);
  expect(await findLandCrossings(p)).toEqual([{ pod: "K", fromWeek: 20, toWeek: 21 }]);
});
