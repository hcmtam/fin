# Case study: fetching OBIS by map tiles

Fin shows orca sightings from two sources. GBIF records are loaded at build time. OBIS records are fetched live from the [OBIS API](https://api.obis.org) as the map moves. This case study covers how the live OBIS fetching was changed from one request per view to fixed, cached map tiles, and what that changed in practice.

**Result in one line:** over the same 15 map moves, the tiled version sent **4 requests instead of 13** and downloaded **241 kB instead of 1.1 MB**. The trade-off was a slower first load, which pre-built static tiles then removed.

## The problem

Before the change (`main`), every time the map stopped moving, the app waited 400 ms and asked OBIS for the orca records inside the exact view.

- **Repeated requests.** Every pan or zoom sent a new request, even back to ground already seen. A small cache only helped when you returned to the *exact* same view.
- **A cap on results.** OBIS returns at most 5,000 records per request. Busy or wide views were cut short, and the app showed "Showing 5,000 of N OBIS sightings in view".
- **Waiting after every move.** Each move cost 1.3–3 seconds before the dots updated.

## Options considered

| Option | How it works | Why chosen or not |
|---|---|---|
| By view (before) | One request for the exact view after each move | Simple, but repeats work and hits the 5,000 cap |
| **Fixed tiles (chosen)** | Split the world into a fixed grid. Fetch each tile once, in full, and reuse it | Reuses work across moves, no cap, still live data |
| Full snapshot | Download every OBIS orca record (about 39,000) into one static file at build time | No live requests at all, but data is only as fresh as the last build. Explored in a separate experiment, kept for later. |

## How the tiles work

- **A fixed grid.** The app uses the standard Web Mercator tile grid that web maps use. At level 5 the world is 32 × 32 tiles, each 11.25° of longitude wide (about 800 km around the Salish Sea). One or two tiles cover the whole Salish Sea.
- **Independent of map zoom.** Whatever zoom the map shows, data is fetched in level-5 tiles. Zooming in from 5 to 10 needs no new data.
- **Each tile once, in full.** A tile is fetched page by page (5,000 records per page) until it has every record, then kept in the browser.
- **Only new tiles are fetched.** A pan or zoom over held tiles sends no request; moving to new ground fetches only the missing tiles, up to 6 at a time.
- **Bigger tiles when zoomed far out.** A view never needs more than 24 tiles. If it would, the app steps down to level 4 (or lower). A tile is not fetched if a bigger parent tile is already held, because the parent holds all its records.
- **The view is cut from the tiles.** Only records inside the view are shown, each once, so the dots, heat map, month ruler and year filter work as before.
- **Bounded memory.** The browser keeps up to about 60,000 records, dropping the oldest tiles first. All of OBIS's orca records are about 39,000.

The code is in [`lib/obisTiles.ts`](../../apps/web/lib/obisTiles.ts) and [`components/useObis.ts`](../../apps/web/components/useObis.ts), with tests in [`lib/obisTiles.test.ts`](../../apps/web/lib/obisTiles.test.ts) and [`components/useObis.test.ts`](../../apps/web/components/useObis.test.ts).

## Results

Measured on 14 December 2026 with [`scripts/obis-bench.mjs`](../../apps/web/scripts/obis-bench.mjs). The script opens the site in Chrome (1280 × 800), switches to OBIS, makes the same 15 keyboard moves on the map, and records each OBIS request, its size and how long it took.

### Totals

| | Before: by view | Live tiles | Static tiles |
|---|---|---|---|
| Requests | 13 to OBIS | 4 to OBIS | **5 tile files, 0 to OBIS** |
| Data downloaded | 1,099 kB | 241 kB | **68 kB** |
| Total time waiting | 25.9 s | 5.5 s | **2.1 s** |
| First load | 2.6 s | 5.5 s | **2.1 s** |
| Each move after that | 1.3–3.0 s | instant (no request) | instant (no request) |

**Static tiles** (measured 15 December 2026) are the same tiles, built once per deploy and refreshed weekly by GitHub Actions, and shipped with the site as files. The 5 requests are the index and 4 tile files, compressed. They were served from a local build, so on GitHub Pages expect a little more time for the network; OBIS is not asked at all, and every visitor shares the same files.

### Move by move

| Move | Before: requests | Before: kB | Before: ms | After: requests | After: kB | After: ms |
|---|---|---|---|---|---|---|
| Open OBIS | 1 | 84 | 2,645 | 4 | 241 | 5,495 |
| Pan east | 1 | 84 | 1,494 | 0 | 0 | 0 |
| Pan east again | 1 | 84 | 2,739 | 0 | 0 | 0 |
| Pan back west | 1 | 84 | 2,808 | 0 | 0 | 0 |
| Pan back to start | 1 | 84 | 1,505 | 0 | 0 | 0 |
| Zoom in | 1 | 21 | 1,252 | 0 | 0 | 0 |
| Zoom out | 1 | 73 | 1,561 | 0 | 0 | 0 |
| Pan south | 1 | 72 | 1,586 | 0 | 0 | 0 |
| Pan back north | 1 | 73 | 2,057 | 0 | 0 | 0 |
| Zoom out wide | 1 | 146 | 1,860 | 0 | 0 | 0 |
| Zoom back in | 0 | 0 | 0 | 0 | 0 | 0 |
| Pan far east | 1 | 75 | 1,526 | 0 | 0 | 0 |
| Pan far back west | 1 | 73 | 2,971 | 0 | 0 | 0 |
| Zoom out to the ocean | 1 | 146 | 1,862 | 0 | 0 | 0 |
| Zoom back to the coast | 0 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **13** | **1,099** | **25,866** | **4** | **241** | **5,495** |

"Before" ran against the live site, [hcmtam.github.io/fin](https://hcmtam.github.io/fin/). "After" ran against a production build of the branch served locally. Both send their OBIS requests to the same API, so the OBIS numbers are comparable.

## Trade-offs and limits

- **Slower first load.** The first view takes about twice as long (5.5 s vs 2.6 s), because it fetches whole tiles, past the 5,000 cap, rather than one capped view. Every move after that is free.
- **More complete data.** The old version showed at most 5,000 records per view. The tiled version shows every record in view. Part of the larger first load is the area around the view, held for later moves.
- **The route stayed close to home.** All 15 moves stayed within the first 2 tiles, so every later move hit the cache. A route that crosses to new ground would fetch new tiles and show smaller savings.
- **Zooming far out fetches again.** Past about 24 tiles in view (somewhere between map zoom 5 and 4 on a laptop), the app switches to bigger level-4 tiles and fetches again, even over ground it already holds at level 5.
- **One run.** OBIS response times vary. These are single-run numbers, not averages.
- **Each browser keeps its own cache.** Live tiles live in the page's memory and are lost on reload. Static tiles fix the sharing: every visitor reads the same files, at the cost of data up to a week old.

## Summary

Cached tiles cut OBIS traffic from 13 requests and 1.1 MB to 4 requests and 241 kB over the same 15 moves, made every later move instant and removed the 5,000-record cap. The cost was a slower first load (5.5 s vs 2.6 s), which building the tiles once per deploy as static files then removed: 2.1 s and 68 kB, with no calls to OBIS.
