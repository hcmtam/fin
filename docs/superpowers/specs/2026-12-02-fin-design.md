# Fin — design

Date: 2026-12-02 · Status: draft for approval

## Intent

A one-page scrolling data story that follows the Southern Resident killer whales
(J, K and L pods) through a typical year. It's a portfolio piece showing
geospatial work, scientific data, scrollytelling and data visuals. The core
image: a season-coloured path that draws itself on an OpenStreetMap transport
map as the reader scrolls, with the ferry and shipping routes visible
underneath, driven by a Reveal-style ruler at the bottom of the screen.

The approved look is the preview in `docs/preview/index.html`. It's a single
HTML file with illustrative data. The real app should keep its layout,
toolbar, ruler and motion.

## Goals

- Scroll through a year (Jan to Dec, four seasons) and watch the path draw on
  the map, with the camera reframing at each season.
- Ruler: a horizontal tape fixed to the bottom with a centre needle and one
  tick per month. A season's first month gets a taller tick and a colour
  swatch. Each tick shows that month's sighting count. Click a tick to jump
  there; drag the tape to scrub.
- Top toolbar copies the style of Reveal's (thenuvostudio.github.io/reveal):
  a brand with a logo, and bold white icon buttons with drop shadows (Play,
  Sightings toggle, season chip, Transport layer toggle, Info, Settings).
- Story cards (one per season, plus an intro) scroll over the fixed map. Their
  text comes from Strapi.
- Real data: public orca sightings stored in PostGIS. The path is derived from
  them, and the raw sighting points are also shown as faded dots.

## Non-goals (v1)

- Live or real-time data; the data refreshes when the import is re-run.
- Choosing a year. v1 shows one "typical year" combined from several years
  (see Data).
- Other species, user accounts, comments.
- Deployment. v1 runs locally with Docker; hosting is a later decision.

## Anti-goals (a failure even if it works)

- Presenting the derived path as a GPS track. The page must say it's inferred
  from sightings.
- A path that visibly cuts across land.
- Scroll jank. Scrubbing must stay smooth at 60 fps on a laptop.
- Mixing in other orcas (Bigg's/transient orcas) without saying so.

## Stack (decided by the user)

Next.js (App Router) + React + TypeScript + Tailwind, with GSAP ScrollTrigger
for scroll-driven motion and MapLibre GL JS (the open-source Mapbox GL fork)
for the map. Map tiles come from Thunderforest's Transport style, which is
built on OpenStreetMap. The database is PostgreSQL with PostGIS for map data,
and Strapi holds the text content.

## Approaches considered

1. **Next.js queries PostGIS at build time (chosen).** A
   server component queries PostGIS and Strapi and passes the map data to a
   client map component. Simple, fast for readers, no API to maintain.
2. A separate map API (Express or Strapi custom routes) that serves map data at
   request time. More moving parts for data that changes rarely.
3. Export static map data files from the import and skip the database at
   runtime. Simplest, but it hides the PostGIS work this piece exists to show.

## Architecture

```
fin/  (Bun workspace; Node 23 runtime for Next and Strapi)
  apps/web      Next.js app (the story page)
  apps/cms      Strapi 5 (text content)
  etl/          TS scripts: fetch sightings → PostGIS, build paths
  db/           docker-compose (postgis/postgis:16-3.4), SQL migrations
  docs/         this spec, preview
```

- **One Postgres server** with one database, `orca`. Strapi uses the `public`
  schema; map data lives in the `geo` schema. The two only share the server.
- **Map tiles:** Thunderforest `transport-dark` raster tiles through MapLibre.
  The key goes in `NEXT_PUBLIC_THUNDERFOREST_KEY` and should be restricted by
  site address in the Thunderforest dashboard. If no key is set, the map falls
  back to plain OSM tiles, dimmed, as in the preview.

### Data

- **Source:** the ETL has a pluggable source adapter. Try first: **Acartia**
  (the Salish Sea sightings data cooperative; it may need a registered token).
  Fallbacks: **OBIS** and **GBIF** occurrence APIs (open, no key), queried for
  *Orcinus orca* in a box covering the coast from northern California to
  northern Vancouver Island, out to about 127°W. Checking access to the source
  is the first build step.
- **Ecotype filter:** keep Southern Resident records where the source labels
  them (ecotype or pod fields). If the chosen source can't separate them, the
  page says "all orca sightings", and the path still uses only labelled
  Southern Resident records if there are enough of them.
- **Typical year:** sightings from 2019–2024, grouped by calendar month
  across years.
- **Tables (`geo` schema):**
  - `sightings(id, source, source_id UNIQUE, observed_at timestamptz,
    ecotype text, pod text, count int, geom geometry(Point,4326))`, with a
    spatial (GIST) index on `geom`.
  - `path_nodes`: a materialized view, one row per ISO week. Its point is the
    **medoid**: the real sighting nearest the week's centroid. Using a real
    sighting keeps every node in the water. Each row also stores the week's
    month and season.
  - `path_line`: a view that joins the nodes into one ordered line.
- **Land check:** an ETL step flags line segments that cross land, using
  OSM land polygons (osmdata.openstreetmap.de, simplified). Flagged segments
  get a waypoint at the nearest point in the water. The import fails loudly if
  any crossing remains.

### Web app

- `app/page.tsx` (server component, refreshed daily) loads:
  - map data from PostGIS through `pg`: path nodes with their `t` (month
    position, 0–12), plus the sightings as points carrying `m` (month) and `s`
    (season), and the per-month counts;
  - the Story and Chapters from Strapi's REST API.
- Client components:
  - `OrcaMap`: MapLibre with sources for the full path (dashed), the drawn
    path (coloured by season, with a glow), the sighting dots and the orca
    marker. Reframes the camera when the season changes.
  - `Ruler`: tape, ticks, needle, readout; dragging and clicking set the scroll
    position.
  - `Toolbar`: the Reveal-style buttons.
  - `StoryCards`: one 90vh section per month, with a card wherever Strapi has a
    chapter.
  - `useYearProgress`: one ScrollTrigger over the month sections that writes
    `t` (0–12) to a small store. Map, ruler and toolbar read from it. Map
    updates are batched to one per animation frame.
- Pure functions (testable): `headAt(nodes, t)`, `drawnSegments(nodes, t)`,
  `seasonOf(month)`, `tapeOffset(t, tickWidth)`.
- Accessibility: buttons have aria-labels; respect `prefers-reduced-motion`
  (no camera flights, instant tape); the ruler works by keyboard (←/→ change
  month); a text-only data note sits at the end of the story.
- Mobile (≤720px): cards sit at the top, the ruler ticks are narrower, and the
  season chip is hidden.

### Strapi content types

- `story` (single type): title, intro (rich text), data-note (rich text),
  attribution.
- `chapter` (collection): month (0–11, unique), heading, body (rich text).
  The season is derived from the month in code, not stored.
- Public role: read-only `find` on both. The web app reads with an API token
  from the environment.

## Testing

- Unit (Vitest): the pure functions above.
- SQL: an integration test against a test PostGIS container seeds known
  sightings and checks the medoid nodes, the ordering, and that no line
  crosses land.
- End to end (Playwright): load the page, scroll to mid-year, and check the
  ruler readout says "Jul · Summer", the card heading comes from the Strapi
  fixture, and the console has no errors.

## Decided by the user after the builder check

- **No Strapi (2026-12-02).** The story text is six cards, so it lives in
  `apps/web/content/story.json` (title, intro, dataNote, attribution,
  chapters) and is validated at build time. That leaves one less service to
  run and host. The "Strapi content types" section below is kept only as
  history.

- **Data source deferred; build on mock data.** v1 ships with a `mock`
  source adapter that generates seeded, plausible per-pod sightings
  (J inland all year; K and L on the outer coast in winter and spring,
  inland in summer and fall). Mock rows carry `source = 'mock'` and go through
  the same PostGIS pipeline as real ones. The page shows an "illustrative
  data" note while any mock rows are loaded. Acartia stays the top candidate.
  Swapping it in later must need only a new adapter, with no schema or UI
  changes. (DFO Whale Insight was ruled out: it covers Atlantic right whales
  only, and its data can't be reused.)

- **One path per pod (J, K, L).** `sightings.pod` is required for a sighting
  to count towards a path. `path_nodes` and `path_line` are built per pod,
  and the map draws three lines with one orca marker each. Sightings with no
  pod still appear as faded dots.
  - Claude's call: each **line is coloured by its pod**, while the season
    colours stay on the ruler, the season chip, the sighting dots and the
    cards. Each ruler tick shows the count for each pod (e.g. J 12 · K 4 · L 6).

- **Path lines are built in JS.** The line geometry comes from
  `apps/web/lib/mapData.ts`, not from a `path_line` view.

- **No month or season columns on `path_nodes`.** The app derives them from
  the week with `weekToT` and `seasonOf`.

- **Water-waypoint fix deferred.** The automatic fix for paths that cross
  land waits until there is real data. For now, a crossing fails the import.

## Calls made after the builder check (Claude's, open to correction)

- **Sparse weeks:** a week with fewer than 3 sightings gets no node of its
  own. The path is interpolated across the gap and drawn as a thinner dashed
  "inferred" stretch, and the ruler tick shows the low count.
- **Data licence:** the source check in step 1 also confirms that the data
  may be shown on a public page. If it may not, use the next source.
- **Runtime:** the page is generated once at build time (no daily
  refresh), so it can be exported later to a static host. Postgres and Strapi
  are then only needed at build time.

## Left to the builder

The exact Tailwind tokens (start from the preview's CSS), the ISR interval,
how the ETL is scheduled (manual `bun run etl` is fine for v1), the logo artwork,
and the Strapi admin setup.
