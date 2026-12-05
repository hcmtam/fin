import type { SightingRow, SourceAdapter } from "./types";

// Routes [lon, lat]. The original waypoints come from the K array in docs/preview/index.html;
// intermediate points were added (A* over the land mask, 0.015 degree clearance, anchors snapped
// to open water) so that
// every straight segment between consecutive route points stays in water.
// Inland = lon > -124.0 (Salish Sea / Puget Sound), coastal = lon <= -124.0.
type Pt = [number, number];
const J_LOOP: Pt[] = [[-123.6,48.25],[-123.23,48.4],[-123.2,48.43],[-123.23,48.45],[-123.25,48.45],[-123.2,48.5],[-123.25,48.65],[-123.28,48.73],[-123.2,48.7],[-123.02,48.77],[-123.2,48.7],[-123.28,48.73],[-123.25,48.65],[-123.2,48.6],[-123.25,48.65],[-123.28,48.73],[-123.2,48.7],[-123.03,48.78],[-123.03,48.8],[-123.15,49.02],[-123,48.77],[-123.2,48.7],[-123.28,48.73],[-123.2,48.55],[-123.15,48.48],[-122.95,48.3],[-122.68,48.1],[-122.65,48.03],[-122.65,48],[-122.53,47.93],[-122.5,47.9],[-122.45,47.78],[-122.45,47.7],[-122.45,47.68],[-122.4,47.45],[-122.45,47.65],[-122.45,47.75],[-122.45,47.78],[-122.5,47.9],[-122.6,48],[-122.69,48.11],[-122.8,48.18],[-123.6,48.25]];
const KL_INLAND: Pt[] = [[-123.6,48.25],[-123.23,48.4],[-123.2,48.43],[-123.23,48.45],[-123.25,48.45],[-123.2,48.5],[-123.25,48.65],[-123.28,48.73],[-123.2,48.7],[-123.02,48.77],[-123.2,48.7],[-123.28,48.73],[-123.25,48.65],[-123.2,48.6],[-123.25,48.65],[-123.28,48.73],[-123.2,48.7],[-123.03,48.78],[-123.03,48.8],[-123.15,49.02],[-123,48.77],[-123.2,48.7],[-123.28,48.73],[-123.25,48.5],[-123.28,48.4],[-123.53,48.3],[-123.63,48.28],[-124.2,48.35]];
const KL_COASTAL: Pt[] = [[-124.2,48.35],[-124.6,48.4],[-124.68,48.43],[-124.75,48.4],[-124.75,48.15],[-124.7,47.8],[-124.45,46.95],[-124.35,46.4],[-124.25,46.22],[-124.95,47],[-124.95,47.8],[-124.9,48.3],[-124.75,48.4],[-124.65,48.43],[-123.6,48.25]];

const PODS = ["J", "K", "L"] as const;
type Pod = (typeof PODS)[number];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function coastal(pod: Pod, month: number): boolean {
  return pod !== "J" && (month <= 3 || month === 11); // 0-based: Dec-Apr
}

// The pod moves along its route at a pace of at most one route point per week,
// so consecutive weekly positions are neighbours on the route. J loops inland
// all year; K and L spend Dec-Apr on the coast and May-Nov inland.
function waypoint(pod: Pod, month: number, dayFrac: number): Pt {
  let route: Pt[];
  let p: number;
  if (pod === "J") {
    route = J_LOOP;
    p = (month + dayFrac) / 12;
  } else if (coastal(pod, month)) {
    route = KL_COASTAL;
    p = (((month + 1) % 12) + dayFrac) / 5; // Dec = 0 ... Apr = 4
  } else {
    route = KL_INLAND;
    p = (month - 4 + dayFrac) / 7; // May = 0 ... Nov = 6
  }
  return route[Math.min(route.length - 1, Math.floor(p * route.length))]!;
}

export function mockAdapter(seed = 7): SourceAdapter {
  return {
    name: "mock",
    async *fetch(range) {
      const rnd = mulberry32(seed);
      for (let year = 2019; year <= 2024; year++) {
        for (let month = 0; month < 12; month++) {
          const seasonal = Math.sin(((month - 1) / 12) * Math.PI); // peaks ~Jul
          for (const pod of PODS) {
            const thin = pod !== "J" && (month === 1 || month === 2);
            const n = thin
              ? 1 + Math.floor(rnd() * 4) // 1-4 / month: leaves empty weeks
              : Math.min(40, 15 + Math.floor((0.4 * rnd() + 0.6 * seasonal) * 26));
            const days = thin ? 14 : 28; // thin months: first two weeks only
            for (let i = 0; i < n; i++) {
              const day = 1 + Math.floor(rnd() * days);
              const hour = 6 + Math.floor(rnd() * 12);
              const [wx, wy] = waypoint(pod, month, (day - 1) / 28);
              const lon = wx + (rnd() - 0.5) * 0.02;
              const lat = wy + (rnd() - 0.5) * 0.02;
              const nullPod = rnd() < 0.1;
              const observedAt = new Date(Date.UTC(year, month, day, hour));
              const row: SightingRow = {
                source: "mock",
                sourceId: `${pod}-${year}-${month + 1}-${i}`,
                observedAt,
                ecotype: "SRKW",
                pod: nullPod ? null : pod,
                count: 1 + Math.floor(rnd() * 12),
                lon,
                lat,
              };
              if (observedAt >= range.from && observedAt < range.to) yield row;
            }
          }
        }
      }
    },
  };
}
