# Case study: coastline detail and the year path

Fin uses one land file, [`etl/data/land-salish.geojson`](../../etl/data/land-salish.geojson), at build time for two jobs:

- **Filtering sightings.** A record that falls on land is dropped ([`etl/src/load.ts`](../../etl/src/load.ts)).
- **Routing the year path.** The weekly path between sightings is routed through water on a grid built from the land, so it goes around islands ([`etl/src/track.ts`](../../etl/src/track.ts), [`etl/src/route.ts`](../../etl/src/route.ts)).

The file is cut from Natural Earth 10m land by [`etl/scripts/build-land.ts`](../../etl/scripts/build-land.ts). This case study started as "is a more detailed coastline worth it?" and found that the routing grid matters more than the coastline.

**Result in one line:** the coarse coastline drops **101 of 987 GBIF records (10%)**, most of them on the shore, while the routing grid sends some weekly hops on **detours up to 25 times the straight line** and lets **3 steps cross land**. Three changes to the ETL fixed the path: no land crossings, the path cut from 2,604 km to 1,818 km, and turns sharper than 90° down from 43 to 0. A detailed coastline was not tested.

## The problem

Drawing the land file over a detailed basemap shows where Natural Earth 10m falls short in the Salish Sea:

- **Missing islands.** Blakely Island in the San Juan Islands has no land at all, and most small islets around the Gulf and San Juan Islands are missing. To the ETL they are water.
- **Coarse shores.** The main islands (Salt Spring, Galiano, Mayne, San Juan, Orcas, Lopez) are there, but their outlines cut corners: some edges sit out in the water, others sit inside the land.
- **Fine at a distance.** At the scale of the whole region, the mainland coast and Puget Sound match the basemap well.

This matters most in exactly the place the story is about: the San Juan and Gulf Islands are where the J, K and L pods spend much of the year.

## What the current data shows

Measured on 19 December 2026 against the local build database, using only GBIF records from 2019–2024 (the build also loads illustrative mock records, which are left out here).

### Sightings

| Check | Result |
|---|---|
| GBIF records in the area and date range | 987 |
| Dropped as "on land" | **101 (10%)** |
| … of those, within 250 m of the shore | 37 |
| … within 500 m | **64** |
| … within 1 km | 85 |
| … deepest inland | 5.3 km |
| Kept | 886 |
| Kept and within 500 m of the shore | 146 (16% of kept) |
| On or near Blakely Island | 0 |

- **Most dropped records are on the shore, not inland.** Plotted on the map, they line the coast around Victoria, Sooke and the Gulf Islands, where Natural Earth's coarse edge sits out in the water. These are very likely real sightings lost to the coastline, not bad coordinates.
- **A few are true errors.** The 16 dropped records more than 1 km inland (up to 5.3 km) are probably wrong coordinates, and dropping them is right.
- **The missing island has no effect yet.** No sighting falls on Blakely Island.

### The year path

The current path has 426 points over 44 weekly hops, 2,604 km in all.

- **Three steps cross land** (30 m, 207 m and 598 m over land), near Nanaimo and Gabriola and in Sansum Narrows by Salt Spring Island.
- **Seven of 44 hops are more than 3 times the straight line.** The worst two are week 48 → 50 and 50 → 52 near Pender and Mayne Islands: 6 km apart in a straight line, routed **148 km** around the islands.

## Why the path does this

The path is routed on two grids, tried in order ([`track.ts`](../../etl/src/track.ts)):

1. **A cautious grid** (about 0.7 km cells) with land grown by one cell, so routes keep off the shore.
2. **A finer grid** (half the cell size), used only when the first cannot connect the two points.

Both causes come from this setup, not from the coastline:

- **Land crossings.** A cell counts as land only when its centre is inside a land polygon. Thin points of land and corners that fall between centres become water on the finer grid, which is not grown, so a straight step can clip them.
- **Long detours.** Growing land by one cell closes narrow channels such as those between the Gulf Islands. If the cautious grid can still connect the two points the long way round, it does, and the finer grid that would find the short channel is never tried.

## Routing experiments

Each variant rebuilt the path from the same 45 weekly nodes and the same Natural Earth land. Land crossings and length were measured exactly in PostGIS.

| Variant | Grids | Steps crossing land | Path length | Hops > 3× straight |
|---|---|---|---|---|
| A (current) | grown 0.7 km, then plain 0.35 km | 3 | 2,604 km | 7 |
| B | grown 0.7 km, then grown 0.35 km | 0 | 2,701 km | – |
| C | grown 0.7 km, then plain 0.18 km | 3 | 2,602 km | – |
| **D** | grown 0.7 km, then **edge-marked** 0.35 km | **0** | 2,606 km | 7 |
| F | edge-marked 0.7 km, then edge-marked 0.35 km | 0 | 1,989 km | 5 |
| **G** | grown 0.7 km, but the edge-marked 0.35 km route when it is under ⅔ of the length | **0** | **1,817 km** | – |

"Edge-marked" means a cell also counts as land when any land edge passes through it, not just when its centre is inside. Variants A–F each took about 0.1–0.2 s to route.

- **D is the smallest fix for the crossings.** It changes one grid, removes all 3 crossings and leaves the path almost the same (+2 km).
- **G fixes the detours.** It keeps the cautious route unless a safe route on the finer grid is much shorter, which happened for 7 hops. The ratio is a choice: 1.2 gives 1,743 km (11 hops swapped), 2 gives 1,896 km (5 hops).
- **B and C don't help.** Growing the finer grid closes more channels and lengthens the path. A finer plain grid still lets steps clip land.
- **F hugs the shore.** Without the grown grid, routes run within one cell of the land, which looks less natural on the map.

## What was applied

Three changes went into [`route.ts`](../../etl/src/route.ts) and [`track.ts`](../../etl/src/track.ts), each covered by tests:

- **Edge-marked finer grid (D).** `markEdges` marks every cell a land edge passes through, so the finer grid can no longer clip thin points of land.
- **Shorter safe route (G).** `route` keeps the cautious grid's route unless the finer grid's is more than 1.5 times shorter.
- **Rounded turns.** `smoothTrack` replaces each corner sharper than 20° with a curve of up to about 3 km, checked against the finer grid and tried smaller (down to a sixteenth) where land is close. A node's week and count move to the middle of its curve. It also folds the out-and-back spikes where a weekly node sits in a cell grown into land: the route went out to the node and straight back, and now passes beside it.

The About the data text now says the path shows the general direction of travel week to week, not the route the whales actually swam.

| | Before | After |
|---|---|---|
| Steps crossing land | 3 | **0** |
| Path length | 2,604 km | **1,818 km** |
| Turns sharper than 90° | 43 (39 at weekly nodes) | **0** |
| Turns sharper than 45° | – | 7 |
| Sharpest turn | 180° | **52°** |
| Path points | 426 | 2,519 |
| Time to route and smooth | about 0.2 s | 0.4 s |

Real orcas do turn sharply when they forage, but over tens to hundreds of metres. At one node a week, the old sharp corners were an artefact of joining weekly points with straight lines.

## Options for the coastline itself

| Option | Detail | Status |
|---|---|---|
| **Natural Earth 10m (current)** | 7 polygons, 4,862 points, 107 kB; public domain | Kept |
| GSHHG full resolution, level 1 | Every island, including Blakely and the islets; LGPL | Not tested: both official downloads were unavailable (no response, and a 404) |
| OpenStreetMap land polygons | The most detailed, updated daily; ODbL | Not tested: a 933 MB worldwide download, plus ODbL attribution and share-alike terms |

`build-land.ts` already accepts `--zip` and `--shp`, so either can be tried without code changes.

## Trade-offs and limits

- **A better coastline is the fix for dropped records, not for the path.** The 64 shore records within 500 m are the ones a detailed coastline would most likely recover. The path problems come from the grid and would remain.
- **A finer coast can close channels.** More detailed shores narrow the gaps between islands, so a coastline switch should be paired with variant G, or the detours would get worse.
- **Mock records are not counted.** The site also shows illustrative mock sightings. They go through the same land filter but were left out of every count here.
- **One data set, one region.** The numbers come from one GBIF download. They are cheap to repeat after each refresh.

## Summary

The coarse Natural Earth coastline drops 101 of 987 GBIF records (10%), 64 of them within 500 m of the shore, which are most likely real sightings. The bigger problem was the routing grid: a land cell needed its centre inside the polygon, and growing land closed narrow channels. That let 3 steps cross land and sent 7 of 44 hops on detours up to 25 times the straight line. Marking land edges on the finer grid, taking the finer route when it is much shorter and rounding the turns removed the crossings, cut the path from 2,604 km to 1,818 km and left no turn sharper than 52°. A detailed coastline is the next step for the dropped records, but it was not tested.
