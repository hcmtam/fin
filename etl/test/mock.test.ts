import { expect, test } from "vitest";
import { mockAdapter } from "../src/sources/mock";
import type { SightingRow } from "../src/sources/types";

const RANGE = { from: new Date("2019-01-01T00:00:00Z"), to: new Date("2025-01-01T00:00:00Z") };

async function collect(seed?: number): Promise<SightingRow[]> {
  const out: SightingRow[] = [];
  for await (const r of mockAdapter(seed).fetch(RANGE)) out.push(r);
  return out;
}

function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - y0) / 86400000 + 1) / 7);
}

test("same seed gives identical rows", async () => {
  expect(await collect(7)).toEqual(await collect(7));
});

test("all pods present, mock source, SRKW, ~10% null pod", async () => {
  const rows = await collect();
  const pods = new Set(rows.map((r) => r.pod));
  expect(pods).toEqual(new Set(["J", "K", "L", null]));
  expect(rows.every((r) => r.source === "mock" && r.ecotype === "SRKW")).toBe(true);
  const nullShare = rows.filter((r) => r.pod === null).length / rows.length;
  expect(nullShare).toBeGreaterThan(0.05);
  expect(nullShare).toBeLessThan(0.15);
  expect(new Set(rows.map((r) => r.sourceId)).size).toBe(rows.length);
  expect(rows.every((r) => r.observedAt.getUTCFullYear() >= 2019 && r.observedAt.getUTCFullYear() <= 2024)).toBe(true);
});

test("January: J inland, K mostly coastal", async () => {
  const jan = (await collect()).filter((r) => r.observedAt.getUTCMonth() === 0);
  const j = jan.filter((r) => r.pod === "J");
  const k = jan.filter((r) => r.pod === "K");
  expect(j.length).toBeGreaterThan(0);
  expect(j.every((r) => r.lon > -124.0)).toBe(true);
  expect(k.filter((r) => r.lon < -124.0).length / k.length).toBeGreaterThanOrEqual(0.6);
});

test("at least one K ISO-week in Feb-Mar has <3 rows summed over all years", async () => {
  const rows = (await collect()).filter((r) => r.pod === "K");
  const byWeek = new Map<number, number>();
  for (const r of rows) {
    const m = r.observedAt.getUTCMonth();
    if (m === 1 || m === 2) byWeek.set(isoWeek(r.observedAt), (byWeek.get(isoWeek(r.observedAt)) ?? 0) + 1);
  }
  const sparse = [8, 9, 10, 11, 12].filter((w) => (byWeek.get(w) ?? 0) < 3);
  expect(sparse.length).toBeGreaterThan(0);
});
