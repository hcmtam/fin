import { expect, test } from "vitest";
import { buildGrid, clear, markEdges, route, routeTrack, smoothTrack, snap, type LonLat } from "../src/route";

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

// A sliver of land narrower than a cell, sitting between cell centres (x 2.26..2.36; centres sit at 2.125 and 2.375).
const sliver = [[[2.26, 1], [2.36, 1], [2.36, 9], [2.26, 9], [2.26, 1]]] as LonLat[][];

test("a sliver between cell centres is water on a plain grid but land once its edges are marked", () => {
  const plain = buildGrid([sliver], BOX, 0.25, 0.25);
  expect(clear(plain, [1, 5], [4, 5])).toBe(true);
  const marked = markEdges(plain, [sliver]);
  expect(clear(marked, [1, 5], [4, 5])).toBe(false);
  expect(clear(marked, [1, 0.5], [4, 0.5])).toBe(true);
});

test("route takes a later grid's route when it is much shorter than the first grid's", () => {
  // first grid: the wall is closed up to y 8; second grid: the same wall with a gap at y 2..3
  const closed = buildGrid([wall], BOX, 0.25, 0.25);
  const gap = [
    [[[4, -1], [6, -1], [6, 2], [4, 2], [4, -1]]],
    [[[4, 3], [6, 3], [6, 8], [4, 8], [4, 3]]],
  ] as LonLat[][][];
  const open = buildGrid(gap, BOX, 0.25, 0.25);
  const r = route([closed, open], [2, 2.5], [8, 2.5]);
  expect(Math.max(...r.map((p) => p[1]))).toBeLessThan(4);
  for (let i = 1; i < r.length; i++) expect(clear(open, r[i - 1]!, r[i]!)).toBe(true);
});

test("route keeps the first grid's route when a later one is not much shorter", () => {
  const r = route([g, g], [2, 2], [8, 2]);
  expect(r).toEqual(route(g, [2, 2], [8, 2]));
});

const turnAt = (a: LonLat, b: LonLat, c: LonLat) => {
  const d = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) * (180 / Math.PI);
  return d > 180 ? 360 - d : d;
};
const maxTurn = (t: { lon: number; lat: number }[]) => {
  let m = 0;
  for (let i = 1; i + 1 < t.length; i++)
    m = Math.max(m, turnAt([t[i - 1]!.lon, t[i - 1]!.lat], [t[i]!.lon, t[i]!.lat], [t[i + 1]!.lon, t[i + 1]!.lat]));
  return m;
};
const pt = (week: number, n: number, lon: number, lat: number, inferred = false) => ({ week, n, inferred, lon, lat });

test("smoothTrack rounds a sharp turn at a node in open water, keeping its week and count", () => {
  const t = [pt(1, 2, 1, 1), pt(2, 4, 1, 3), pt(3, 1, 3, 3)];
  const s = smoothTrack(g, t, 0.5);
  expect(maxTurn(t)).toBe(90);
  expect(maxTurn(s)).toBeLessThan(30);
  expect(s[0]).toEqual(t[0]);
  expect(s.at(-1)).toEqual(t[2]);
  const node = s.find((p) => p.n === 4)!;
  expect(node.week).toBe(2);
  expect(Math.hypot(node.lon - 1, node.lat - 3)).toBeLessThan(0.5);
  expect(s.filter((p) => p.n > 0)).toHaveLength(3);
  const weeks = s.map((p) => p.week);
  expect(weeks).toEqual([...weeks].sort((a, b) => a - b));
  for (let i = 1; i < s.length; i++) expect(clear(g, [s[i - 1]!.lon, s[i - 1]!.lat], [s[i]!.lon, s[i]!.lat])).toBe(true);
});

test("smoothTrack turns a near U-turn into a hairpin, not a spike", () => {
  const t = [pt(1, 1, 1, 1), pt(2, 1, 1, 3), pt(3, 1, 1.4, 1)];
  expect(maxTurn(t)).toBeGreaterThan(160);
  expect(maxTurn(smoothTrack(g, t, 0.5))).toBeLessThan(90);
});

test("smoothTrack keeps a corner sharp rather than cut it across land", () => {
  // the route round the wall's top corner; rounding it with a big radius would clip the wall
  const t = [pt(1, 1, 3.9, 2), pt(2, 0, 3.9, 8.1), pt(3, 1, 6.1, 8.1), pt(4, 1, 6.1, 2)];
  const s = smoothTrack(g, t, 3);
  for (let i = 1; i < s.length; i++) expect(clear(g, [s[i - 1]!.lon, s[i - 1]!.lat], [s[i]!.lon, s[i]!.lat])).toBe(true);
  expect(s.filter((p) => p.n > 0).map((p) => p.week)).toEqual([1, 3, 4]);
});

test("smoothTrack folds an out-and-back spike to a node on land into the water point beside it", () => {
  // routes into and out of a node both pass the same snapped water cell, then poke out to the node
  const t = [pt(10, 3, 1, 1), pt(10.9, 0, 3, 3), pt(11, 5, 3.1, 3.05, true), pt(11.1, 0, 3, 3), pt(12, 2, 3, 6)];
  const s = smoothTrack(g, t, 0.5);
  expect(s.some((p) => p.lon === 3.1 && p.lat === 3.05)).toBe(false);
  const node = s.find((p) => p.n === 5)!;
  expect(node).toMatchObject({ week: 11, inferred: true });
  expect(Math.hypot(node.lon - 3, node.lat - 3)).toBeLessThan(0.5);
  expect(maxTurn(s)).toBeLessThan(30);
});
