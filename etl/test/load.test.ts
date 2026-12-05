import { afterAll, beforeAll, expect, test } from "vitest";
import { pool } from "../src/db";
import { loadLand, loadSightings } from "../src/load";
import { migrate } from "../src/migrate";
import { mockAdapter } from "../src/sources/mock";
import type { SightingRow } from "../src/sources/types";

const p = pool("postgres://fin:fin@localhost:5441/orca");
beforeAll(async () => {
  await p.query("drop schema if exists geo cascade");
  await migrate(p);
});
afterAll(() => p.end());

async function* of(rows: SightingRow[]) {
  yield* rows;
}
const count = async () => (await p.query("select count(*)::int n from geo.sightings")).rows[0].n as number;

test("loadLand replaces land and is repeatable", async () => {
  const n = await loadLand(p);
  expect(n).toBeGreaterThan(0);
  expect(await loadLand(p)).toBe(n);
  expect((await p.query("select count(*)::int n from geo.land")).rows[0].n).toBe(n);
});

test("loading the same rows twice gives the same count", async () => {
  await loadLand(p);
  const rows: SightingRow[] = [];
  for await (const r of mockAdapter().fetch({ from: new Date("2019-01-01"), to: new Date("2020-01-01") })) rows.push(r);
  const first = await loadSightings(p, of(rows));
  const c1 = await count();
  expect(first.inserted).toBe(c1);
  await loadSightings(p, of(rows));
  expect(await count()).toBe(c1);
});

test("mock points are all in water", async () => {
  await loadLand(p);
  const rows: SightingRow[] = [];
  for await (const r of mockAdapter().fetch({ from: new Date("2019-01-01"), to: new Date("2025-01-01") })) rows.push(r);
  const res = await loadSightings(p, of(rows));
  expect(res.skippedOnLand).toBe(0);
});

test("a point on land (Victoria) is skipped", async () => {
  await loadLand(p);
  const row: SightingRow = {
    source: "t", sourceId: "victoria", observedAt: new Date("2020-01-01"),
    ecotype: "SRKW", pod: "J", count: 1, lon: -123.37, lat: 48.43,
  };
  const res = await loadSightings(p, of([row]));
  expect(res.skippedOnLand).toBe(1);
  expect(res.inserted).toBe(0);
});
