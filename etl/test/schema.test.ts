import { afterAll, beforeAll, expect, test } from "vitest";
import { pool } from "../src/db";
import { migrate } from "../src/migrate";

const p = pool("postgres://fin:fin@localhost:5441/orca");
beforeAll(async () => {
  await p.query("drop schema if exists geo cascade");
  await migrate(p);
});
afterAll(() => p.end());

test("tables exist", async () => {
  const r = await p.query(
    "select table_name from information_schema.tables where table_schema='geo'",
  );
  const names = r.rows.map((x) => x.table_name);
  expect(names).toEqual(expect.arrayContaining(["sightings", "land"]));
});

test("pod check rejects X", async () => {
  await expect(
    p.query(
      `insert into geo.sightings(source,source_id,observed_at,pod,geom)
       values ('t','1',now(),'X',ST_SetSRID(ST_MakePoint(0,0),4326))`,
    ),
  ).rejects.toThrow();
});

test("migrate is idempotent", async () => {
  await migrate(p);
  const r = await p.query("select count(*)::int n from geo.migrations");
  expect(r.rows[0].n).toBe(3);
});
