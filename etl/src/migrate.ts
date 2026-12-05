import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type pg from "pg";

const DIR = join(import.meta.dirname, "../../db/migrations");

export async function migrate(p: pg.Pool): Promise<void> {
  const client = await p.connect();
  try {
    // Serialise concurrent runners.
    await client.query("select pg_advisory_lock(7461)");
    await client.query("create extension if not exists postgis");
    await client.query("create schema if not exists geo");
    await client.query(
      "create table if not exists geo.migrations(name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set(
      (await client.query("select name from geo.migrations")).rows.map((r) => r.name),
    );
    for (const f of readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(f)) continue;
      await client.query("begin");
      try {
        await client.query(readFileSync(join(DIR, f), "utf8"));
        await client.query("insert into geo.migrations(name) values ($1)", [f]);
        await client.query("commit");
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7461)").catch(() => {});
    client.release();
  }
}
