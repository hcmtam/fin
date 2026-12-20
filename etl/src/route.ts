// Routing through water: a land mask rasterised onto a lon/lat grid, A* between cells,
// then string-pulling so the path is a few straight runs instead of a staircase.

export type LonLat = [number, number];
export type Box = { minLon: number; maxLon: number; minLat: number; maxLat: number };
type Ring = LonLat[];
type Polygon = Ring[];

export type Grid = {
  lon0: number;
  lat0: number;
  dLon: number;
  dLat: number;
  w: number;
  h: number;
  /** 1 = water, row-major from the south-west corner */
  water: Uint8Array;
};

/** GeoJSON Polygon / MultiPolygon geometries to a flat polygon list. */
export function polygonsOf(geoms: { type: string; coordinates: unknown }[]): Polygon[] {
  const out: Polygon[] = [];
  for (const g of geoms) {
    if (g.type === "Polygon") out.push(g.coordinates as Polygon);
    else if (g.type === "MultiPolygon") out.push(...(g.coordinates as Polygon[]));
  }
  return out;
}

/** Scanline fill: a cell is land when its centre is inside any polygon (even-odd within each). */
export function buildGrid(polys: Polygon[], box: Box, dLon: number, dLat: number): Grid {
  const w = Math.round((box.maxLon - box.minLon) / dLon);
  const h = Math.round((box.maxLat - box.minLat) / dLat);
  const water = new Uint8Array(w * h).fill(1);
  for (const poly of polys) {
    for (let j = 0; j < h; j++) {
      const y = box.minLat + (j + 0.5) * dLat;
      const xs: number[] = [];
      for (const ring of poly) {
        for (let k = 0, n = ring.length; k < n; k++) {
          const [x1, y1] = ring[k]!;
          const [x2, y2] = ring[(k + 1) % n]!;
          if ((y1 <= y && y < y2) || (y2 <= y && y < y1)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k]! - box.minLon) / dLon - 0.5));
        const i1 = Math.min(w - 1, Math.floor((xs[k + 1]! - box.minLon) / dLon - 0.5));
        for (let i = i0; i <= i1; i++) water[j * w + i] = 0;
      }
    }
  }
  return { lon0: box.minLon, lat0: box.minLat, dLon, dLat, w, h, water };
}

/** Grows land by r cells, so routes keep off narrow spits and islets that fall between cell centres. */
export function dilate(g: Grid, r = 1): Grid {
  const water = new Uint8Array(g.water);
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++) {
      if (g.water[j * g.w + i]) continue;
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          const x = i + di;
          const y = j + dj;
          if (x >= 0 && y >= 0 && x < g.w && y < g.h) water[y * g.w + x] = 0;
        }
    }
  return { ...g, water };
}

const cellOf = (g: Grid, [lon, lat]: LonLat): [number, number] => [
  Math.min(g.w - 1, Math.max(0, Math.floor((lon - g.lon0) / g.dLon))),
  Math.min(g.h - 1, Math.max(0, Math.floor((lat - g.lat0) / g.dLat))),
];
const centre = (g: Grid, i: number, j: number): LonLat => [g.lon0 + (i + 0.5) * g.dLon, g.lat0 + (j + 0.5) * g.dLat];
export const isWater = (g: Grid, i: number, j: number) => i >= 0 && j >= 0 && i < g.w && j < g.h && g.water[j * g.w + i] === 1;

/** The water cell nearest a point (rings outward), or null when there is none within reach. */
export function snap(g: Grid, p: LonLat, reach = 60): [number, number] | null {
  const [ci, cj] = cellOf(g, p);
  if (isWater(g, ci, cj)) return [ci, cj];
  for (let r = 1; r <= reach; r++) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let di = -r; di <= r; di++) {
      for (const dj of Math.abs(di) === r ? range(-r, r) : [-r, r]) {
        const i = ci + di;
        const j = cj + dj;
        if (!isWater(g, i, j)) continue;
        const d = di * di + dj * dj;
        if (d < bd) [bd, best] = [d, [i, j]];
      }
    }
    if (best) return best;
  }
  return null;
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, k) => a + k);

/** A* over 8-connected water cells; cost in degrees with longitude scaled by cos(latitude). */
export function astar(g: Grid, from: [number, number], to: [number, number]): [number, number][] | null {
  const kx = Math.cos(((g.lat0 + (g.h * g.dLat) / 2) * Math.PI) / 180) * g.dLon;
  const ky = g.dLat;
  const idx = (i: number, j: number) => j * g.w + i;
  const hCost = (i: number, j: number) => Math.hypot((i - to[0]) * kx, (j - to[1]) * ky);
  const gCost = new Float64Array(g.w * g.h).fill(Infinity);
  const prev = new Int32Array(g.w * g.h).fill(-1);
  const closed = new Uint8Array(g.w * g.h);
  const heap = new MinHeap();
  const s = idx(from[0], from[1]);
  const goal = idx(to[0], to[1]);
  gCost[s] = 0;
  heap.push(hCost(from[0], from[1]), s);
  while (heap.size) {
    const cur = heap.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const ci = cur % g.w;
    const cj = (cur - ci) / g.w;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di;
        const j = cj + dj;
        if (!isWater(g, i, j)) continue;
        // no squeezing diagonally between two land cells
        if (di && dj && !isWater(g, ci + di, cj) && !isWater(g, ci, cj + dj)) continue;
        const n = idx(i, j);
        const c = gCost[cur]! + Math.hypot(di * kx, dj * ky);
        if (c < gCost[n]!) {
          gCost[n] = c;
          prev[n] = cur;
          heap.push(c + hCost(i, j), n);
        }
      }
    }
  }
  if (gCost[goal] === Infinity) return null;
  const path: [number, number][] = [];
  for (let c = goal; c !== -1; c = prev[c]!) path.push([c % g.w, Math.floor(c / g.w)]);
  return path.reverse();
}

/** True when the straight run a->b stays on water cells. */
export function clear(g: Grid, a: LonLat, b: LonLat): boolean {
  const steps = Math.ceil(Math.max(Math.abs(b[0] - a[0]) / g.dLon, Math.abs(b[1] - a[1]) / g.dLat) * 3) + 1;
  for (let k = 0; k <= steps; k++) {
    const f = k / steps;
    const [i, j] = cellOf(g, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    if (!isWater(g, i, j)) return false;
  }
  return true;
}

/** Keep only the turning points: from each kept point jump to the farthest one still in sight. */
export function pull(g: Grid, pts: LonLat[]): LonLat[] {
  if (pts.length <= 2) return pts;
  const out: LonLat[] = [pts[0]!];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clear(g, pts[i]!, pts[j]!)) j--;
    out.push(pts[j]!);
    i = j;
  }
  return out;
}

/** A water route from a to b on one grid, ends included, or null when the grid can't connect them. */
function routeOn(g: Grid, a: LonLat, b: LonLat): LonLat[] | null {
  if (clear(g, a, b)) return [a, b];
  const ca = snap(g, a);
  const cb = snap(g, b);
  const cells = ca && cb ? astar(g, ca, cb) : null;
  if (!cells) return null;
  const mid = cells.map(([i, j]) => centre(g, i, j));
  return pull(g, [a, ...mid, b]);
}

/** Length in degrees of latitude, longitude scaled by cos(latitude). */
const lengthOf = (pts: LonLat[]) =>
  pts.slice(1).reduce((s, q, i) => {
    const p = pts[i]!;
    return s + Math.hypot((q[0] - p[0]) * Math.cos((((p[1] + q[1]) / 2) * Math.PI) / 180), q[1] - p[1]);
  }, 0);

/**
 * A water route from a to b, ends included. The first grid that connects them sets the route (e.g. a
 * cautious dilated grid); a later grid (e.g. a finer one that keeps narrow channels open) replaces it
 * only when its route is shorter by more than `shortcut` times. A straight line when none connects them.
 */
export function route(gs: Grid | Grid[], a: LonLat, b: LonLat, shortcut = 1.5): LonLat[] {
  let best: LonLat[] | null = null;
  for (const g of Array.isArray(gs) ? gs : [gs]) {
    if (best?.length === 2) break; // a straight run can't be beaten
    const r = routeOn(g, a, b);
    if (r && (!best || lengthOf(r) * shortcut < lengthOf(best))) best = r;
  }
  return best ?? [a, b];
}

/**
 * Also marks as land every cell a polygon edge passes through, so land thinner than a cell, or a
 * corner between cell centres, still blocks routes.
 */
export function markEdges(g: Grid, polys: Polygon[]): Grid {
  const water = new Uint8Array(g.water);
  const step = Math.min(g.dLon, g.dLat) / 3;
  for (const poly of polys)
    for (const ring of poly)
      for (let k = 0; k + 1 < ring.length; k++) {
        const [x1, y1] = ring[k]!;
        const [x2, y2] = ring[k + 1]!;
        const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / step) + 1;
        for (let s = 0; s <= n; s++) {
          const i = Math.floor((x1 + ((x2 - x1) * s) / n - g.lon0) / g.dLon);
          const j = Math.floor((y1 + ((y2 - y1) * s) / n - g.lat0) / g.dLat);
          if (i >= 0 && j >= 0 && i < g.w && j < g.h) water[j * g.w + i] = 0;
        }
      }
  return { ...g, water };
}

export type WeekNode = { week: number; n: number; lon: number; lat: number };
export type TrackPoint = { week: number; n: number; inferred: boolean; lon: number; lat: number };

/**
 * Routes each hop between weekly nodes through water. Points along a hop get fractional weeks by
 * distance, so the head moves at an even pace; n is 0 off the sighting nodes.
 */
export function routeTrack(g: Grid | Grid[], nodes: WeekNode[]): TrackPoint[] {
  const ns = [...nodes].sort((a, b) => a.week - b.week);
  const out: TrackPoint[] = [];
  ns.forEach((b, k) => {
    if (k === 0) {
      out.push({ week: b.week, n: b.n, inferred: false, lon: b.lon, lat: b.lat });
      return;
    }
    const a = ns[k - 1]!;
    const pts = route(g, [a.lon, a.lat], [b.lon, b.lat]);
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]));
    const total = seg.reduce((x, y) => x + y, 0) || 1;
    const inferred = b.week - a.week > 1;
    let run = 0;
    pts.slice(1).forEach((p, i) => {
      run += seg[i]!;
      const last = i === pts.length - 2;
      out.push({
        week: last ? b.week : a.week + (b.week - a.week) * (run / total),
        n: last ? b.n : 0,
        inferred,
        lon: p[0],
        lat: p[1],
      });
    });
  });
  return out;
}

const SAMPLES = 12; // points per rounded corner; even, so the node sits at the middle one

/** Degrees between the run a->b and the run b->c (0 = straight on). */
function turnOf(a: LonLat, b: LonLat, c: LonLat): number {
  const d = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) * (180 / Math.PI);
  return d > 180 ? 360 - d : d;
}

/**
 * The corner at v rounded by a cubic curve from `r` back along a->v to `r` along v->c (distances in
 * degrees of latitude, longitude scaled by cos(latitude)), or null when the runs are too short.
 */
function roundCorner(a: LonLat, v: LonLat, c: LonLat, r: number): { p0: LonLat; p3: LonLat; curve: LonLat[] } | null {
  const k = Math.cos((v[1] * Math.PI) / 180);
  const xy = (p: LonLat) => [p[0] * k, p[1]] as const;
  const ll = (x: number, y: number): LonLat => [x / k, y];
  const [ax, ay] = xy(a);
  const [vx, vy] = xy(v);
  const [cx, cy] = xy(c);
  const lin = Math.hypot(vx - ax, vy - ay);
  const lout = Math.hypot(cx - vx, cy - vy);
  const rr = Math.min(r, 0.4 * lin, 0.4 * lout);
  if (!(rr > 0)) return null;
  const [ux, uy] = [(vx - ax) / lin, (vy - ay) / lin];
  const [wx, wy] = [(cx - vx) / lout, (cy - vy) / lout];
  const turn = turnOf(a, v, c);
  const h = rr * (0.55 + 0.6 * (turn / 180));
  const P0 = [vx - ux * rr, vy - uy * rr];
  const P3 = [vx + wx * rr, vy + wy * rr];
  // past 120 degrees the in and out runs nearly overlap, so the handles also spread sideways
  // (away from each other) and a near U-turn opens into a round hairpin instead of a spike
  let [nx, ny] = [-uy, ux];
  if (nx * (P3[0]! - P0[0]!) + ny * (P3[1]! - P0[1]!) < 0) [nx, ny] = [-nx, -ny];
  const side = rr * 0.6 * Math.max(0, (turn - 120) / 60);
  const C1 = [P0[0]! + ux * h - nx * side, P0[1]! + uy * h - ny * side];
  const C2 = [P3[0]! - wx * h + nx * side, P3[1]! - wy * h + ny * side];
  const curve: LonLat[] = [];
  for (let s = 1; s < SAMPLES; s++) {
    const t = s / SAMPLES;
    const m = 1 - t;
    const b = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t] as const;
    curve.push(ll(b[0] * P0[0]! + b[1] * C1[0]! + b[2] * C2[0]! + b[3] * P3[0]!, b[0] * P0[1]! + b[1] * C1[1]! + b[2] * C2[1]! + b[3] * P3[1]!));
  }
  return { p0: ll(P0[0]!, P0[1]!), p3: ll(P3[0]!, P3[1]!), curve };
}

/**
 * Folds out-and-back spikes at nodes, then rounds the corners sharper than `minTurn` degrees, each
 * with a curve of up to `r` degrees, so the path reads as a swim rather than a zigzag. A node's week, count and gap flag move to the
 * middle of its curve, close to where it was. A curve that would cross land (on g) is tried smaller,
 * down to a sixteenth of the size, then the corner is left sharp. Ends are kept.
 */
export function smoothTrack(g: Grid, input: TrackPoint[], r = 0.03, minTurn = 20): TrackPoint[] {
  // A node off the water (in a cell grown into land) is reached from the nearest water cell and left
  // through the same one, an out-and-back spike. Fold it: the node's data moves to that water point.
  const pts: TrackPoint[] = [];
  for (let i = 0; i < input.length; i++) {
    const [a, v, c] = [pts.at(-1), input[i]!, input[i + 1]];
    if (a && c && i + 2 < input.length && a.lon === c.lon && a.lat === c.lat && a.n === 0 && c.n === 0) {
      pts[pts.length - 1] = { ...v, lon: a.lon, lat: a.lat };
      i++; // c is the same point as a
    } else pts.push(v);
  }
  if (pts.length < 3) return pts;
  const at = (p: TrackPoint): LonLat => [p.lon, p.lat];
  const out: TrackPoint[] = [pts[0]!];
  for (let i = 1; i + 1 < pts.length; i++) {
    const [a, v, c] = [pts[i - 1]!, pts[i]!, pts[i + 1]!];
    let done = false;
    if (turnOf(at(a), at(v), at(c)) >= minTurn) {
      for (const size of [r, r / 2, r / 4, r / 8, r / 16]) {
        const rc = roundCorner(at(a), at(v), at(c), size);
        if (!rc) break;
        const line = [rc.p0, ...rc.curve, rc.p3];
        if (!line.slice(1).every((q, k) => clear(g, line[k]!, q))) continue;
        // weeks run linearly along each half: a->v's share before the node, v->c's after
        const fIn = Math.hypot(rc.p0[0] - v.lon, rc.p0[1] - v.lat) / (Math.hypot(v.lon - a.lon, v.lat - a.lat) || 1);
        const fOut = Math.hypot(rc.p3[0] - v.lon, rc.p3[1] - v.lat) / (Math.hypot(c.lon - v.lon, c.lat - v.lat) || 1);
        const w0 = v.week - fIn * (v.week - a.week);
        const w3 = v.week + fOut * (c.week - v.week);
        out.push({ week: w0, n: 0, inferred: v.inferred, lon: rc.p0[0], lat: rc.p0[1] });
        rc.curve.forEach((q, k) => {
          const t = (k + 1) / SAMPLES;
          if (t === 0.5) out.push({ ...v, lon: q[0], lat: q[1] });
          else if (t < 0.5) out.push({ week: w0 + (v.week - w0) * (t / 0.5), n: 0, inferred: v.inferred, lon: q[0], lat: q[1] });
          else out.push({ week: v.week + (w3 - v.week) * ((t - 0.5) / 0.5), n: 0, inferred: c.inferred, lon: q[0], lat: q[1] });
        });
        out.push({ week: w3, n: 0, inferred: c.inferred, lon: rc.p3[0], lat: rc.p3[1] });
        done = true;
        break;
      }
    }
    if (!done) out.push(v);
  }
  out.push(pts.at(-1)!);
  return out;
}

class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    const { k, v } = this;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= key) break;
      k[i] = k[p]!;
      v[i] = v[p]!;
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  pop(): number {
    const { k, v } = this;
    const top = v[0]!;
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= k.length) break;
        const c = l + 1 < k.length && k[l + 1]! < k[l]! ? l + 1 : l;
        if (k[c]! >= lk) break;
        k[i] = k[c]!;
        v[i] = v[c]!;
        i = c;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return top;
  }
}
