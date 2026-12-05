import { pool } from "./db";
import { loadLand, loadSightings } from "./load";
import { migrate } from "./migrate";
import { findLandCrossings, refreshPaths } from "./paths";
import { gbifAdapter } from "./sources/gbif";
import { refreshTrack, trackLandCrossings } from "./track";
import { mockAdapter } from "./sources/mock";
import type { SourceAdapter } from "./sources/types";


const ADAPTERS: Record<string, () => SourceAdapter> = {
  mock: () => mockAdapter(),
  gbif: () => gbifAdapter(),
};
const RANGE = { from: new Date("2019-01-01T00:00:00Z"), to: new Date("2025-01-01T00:00:00Z") };

async function main() {
  // --source mock,gbif loads several; GBIF has no pods, so paths still come from mock.
  const i = process.argv.indexOf("--source");
  const names = (i >= 0 ? (process.argv[i + 1] ?? "") : "mock").split(",").filter(Boolean);
  const makers = names.map((n) => {
    const make = ADAPTERS[n];
    if (!make) throw new Error(`unknown source: ${n}`);
    return make;
  });
  if (!makers.length) throw new Error("no source given");
  const p = pool();
  try {
    await migrate(p);
    console.log(`land polygons: ${await loadLand(p)}`);
    for (const make of makers) {
      const a = make();
      console.log(a.name, await loadSightings(p, a.fetch(RANGE)));
    }
    await refreshPaths(p);
    const track = await refreshTrack(p);
    if (track) console.log(`gbif track: ${track} points, ${await trackLandCrossings(p)} hops over land`);
    const crossings = await findLandCrossings(p);
    if (crossings.length > 0) {
      for (const c of crossings) console.error(`land crossing: pod ${c.pod} week ${c.fromWeek} -> ${c.toWeek}`);
      process.exitCode = 1;
    }
  } finally {
    await p.end();
  }
}

if (import.meta.main) await main();
