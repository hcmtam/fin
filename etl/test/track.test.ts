import { afterAll, beforeAll, expect, test } from "vitest";
import { pool } from "../src/db";
import { loadLand } from "../src/load";
import { migrate } from "../src/migrate";
import { refreshTrack, trackLandCrossings } from "../src/track";

// Own database: other etl test files drop schema geo in `orca` and files run in parallel.
const ADMIN = "postgres://fin:fin@localhost:5441/orca";
const p = pool("postgres://fin:fin@localhost:5441/orca_track");

beforeAll(async () => {
  const admin = pool(ADMIN);
  try {
    await admin.query("create database orca_track");
  } catch (e) {
    if ((e as { code?: string }).code !== "42P04") throw e;
  } finally {
    await admin.end();
  }
  await p.query("drop schema if exists geo cascade");
  await migrate(p);
  await loadLand(p);
}, 60_000);
afterAll(() => p.end());

async function seed(id: string, date: string, lon: number, lat: number) {
  await p.query(
    `insert into geo.sightings (source, source_id, observed_at, ecotype, pod, count, geom)
     values ('gbif', $1, $2, null, null, null, ST_SetSRID(ST_MakePoint($3, $4), 4326))`,
    [id, date, lon, lat],
  );
}

test("the GBIF track goes round Vancouver Island's tip instead of across it", async () => {
  // Off Sooke (week 10) to Haro Strait east of Sidney (week 12): the straight line crosses Victoria.
  for (let i = 0; i < 3; i++) await seed(`a${i}`, "2021-03-10T12:00:00Z", -123.75, 48.3 + i * 0.001);
  for (let i = 0; i < 3; i++) await seed(`b${i}`, "2021-03-24T12:00:00Z", -123.25, 48.62 + i * 0.001);
  const straight = await p.query(
    `select exists (select 1 from geo.land l where ST_Intersects(l.geom,
       ST_SetSRID(ST_MakeLine(ST_MakePoint(-123.75, 48.3), ST_MakePoint(-123.25, 48.62)), 4326))) x`,
  );
  expect(straight.rows[0].x).toBe(true);

  const n = await refreshTrack(p);
  expect(n).toBeGreaterThan(2);
  expect(await trackLandCrossings(p)).toBe(0);
  const { rows } = await p.query("select week, n, inferred from geo.track_nodes where track = 'G' order by seq");
  expect(rows[0]).toMatchObject({ week: 10, n: 3, inferred: false });
  expect(rows.at(-1)).toMatchObject({ week: 12, n: 3, inferred: true });
});

test("no GBIF rows leaves no track", async () => {
  await p.query("delete from geo.sightings");
  expect(await refreshTrack(p)).toBe(0);
  expect((await p.query("select count(*)::int c from geo.track_nodes")).rows[0].c).toBe(0);
});
