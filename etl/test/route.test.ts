import { expect, test } from "vitest";
import { buildGrid, clear, route, routeTrack, snap, type LonLat } from "../src/route";

// A 10x10 degree sea with a wall of land at x 4..6 from y 0 to 8; the gap is at the top.
const BOX = { minLon: 0, maxLon: 10, minLat: 0, maxLat: 10 };
const wall = [[[4, -1], [6, -1], [6, 8], [4, 8], [4, -1]]] as LonLat[][];
const g = buildGrid([wall], BOX, 0.25, 0.25);

test("buildGrid marks land under the polygon and water elsewhere", () => {
  const at = (x: number, y: number) => g.water[Math.floor(y / 0.25) * g.w + Math.floor(x / 0.25)];
  expect(at(5, 4)).toBe(0);
  expect(at(2, 4)).toBe(1);
  expect(at(5, 9)).toBe(1);
});

test("a hole inside a polygon is water", () => {
  const ring = [[[1, 1], [9, 1], [9, 9], [1, 9], [1, 1]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] as LonLat[][];
  const h = buildGrid([ring], BOX, 0.25, 0.25);
  expect(h.water[Math.floor(5 / 0.25) * h.w + Math.floor(5 / 0.25)]).toBe(1);
  expect(h.water[Math.floor(2 / 0.25) * h.w + Math.floor(2 / 0.25)]).toBe(0);
});

test("clear sees through water but not land", () => {
  expect(clear(g, [1, 1], [1, 9])).toBe(true);
  expect(clear(g, [1, 4], [9, 4])).toBe(false);
});

test("route goes around the wall, every leg in water, ends kept", () => {
  const r = route(g, [2, 2], [8, 2]);
  expect(r[0]).toEqual([2, 2]);
  expect(r.at(-1)).toEqual([8, 2]);
  expect(Math.max(...r.map((p) => p[1]))).toBeGreaterThan(8);
  for (let i = 1; i < r.length; i++) expect(clear(g, r[i - 1]!, r[i]!)).toBe(true);
  expect(r.length).toBeLessThan(8); // pulled tight, not a staircase
});

test("route is a straight line when nothing is in the way", () => {
  expect(route(g, [1, 1], [3, 9])).toEqual([
    [1, 1],
    [3, 9],
  ]);
});

test("snap moves a point on land to nearby water", () => {
  const [i] = snap(g, [5, 4])!;
  expect(i * 0.25 < 4 || i * 0.25 >= 6).toBe(true);
});

test("routeTrack spreads weeks along the route and keeps node weeks and counts", () => {
  const t = routeTrack(g, [
    { week: 12, n: 3, lon: 8, lat: 2 },
    { week: 10, n: 5, lon: 2, lat: 2 },
  ]);
  expect(t[0]).toEqual({ week: 10, n: 5, inferred: false, lon: 2, lat: 2 });
  expect(t.at(-1)).toEqual({ week: 12, n: 3, inferred: true, lon: 8, lat: 2 });
  const weeks = t.map((p) => p.week);
  expect(weeks).toEqual([...weeks].sort((a, b) => a - b));
  expect(t.slice(1, -1).every((p) => p.n === 0 && p.week > 10 && p.week < 12 && p.inferred)).toBe(true);
});
