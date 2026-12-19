<h1 align="center">Fin</h1>

<p align="center">
  <img src="docs/readme/icon.svg" alt="Fin app icon" width="200">
</p>

<p align="center">A year of orca sightings, month by month.</p>

<p align="center">Follow orcas through the Salish Sea across four seasons.</p>

<p align="center">
  <a href="https://hcmtam.github.io/fin/"><b>Open the live site</b></a>
</p>

<p align="center">
  <a href="https://github.com/hcmtam/fin/actions/workflows/ci.yml"><img src="https://github.com/hcmtam/fin/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/hcmtam/fin/actions/workflows/pages.yml"><img src="https://github.com/hcmtam/fin/actions/workflows/pages.yml/badge.svg" alt="Deploy"></a>
</p>

<br>

<p align="center">
  <a href="docs/readme/fin-demo.mp4">
    <img src="docs/readme/fin-demo.webp" alt="Demo: GBIF sightings from January to August, then three sightings near Nanaimo" width="900">
  </a>
</p>

<br>

<table>
  <tr>
    <th width="30%">Feature</th>
    <th width="70%"></th>
  </tr>
  <tr>
    <td width="30%">Drag the ruler to move through the year.</td>
    <td width="70%"><img src="docs/readme/ruler.png" alt="The month ruler with the needle on August, between the summer and fall seasons" width="100%"></td>
  </tr>
  <tr>
    <td width="30%">Each month has a story card: what the orcas are doing, the research behind it, and a chart.</td>
    <td width="70%"><img src="docs/readme/story-card-chart.png" alt="The August story card on its See it tab: whale days per month, with August highlighted" width="340"></td>
  </tr>
  <tr>
    <td width="30%">Show sightings as dots, a heat map or paths.</td>
    <td width="70%"><img src="docs/readme/presentation-picker.png" alt="The presentation picker with path, heat map and dots on, beside the heat map colour bar" width="90"></td>
  </tr>
  <tr>
    <td width="30%">Switch data sources. Each source shows what it records.</td>
    <td width="70%"><a href="docs/readme/subscription.mp4"><img src="docs/readme/subscription.webp" alt="Scrolling the subscription picker from GBIF to OBIS and back" width="300"></a></td>
  </tr>
  <tr>
    <td width="30%">Filter sightings by year.</td>
    <td width="70%"><img src="docs/readme/filter-by-year.png" alt="Filter by year: a bar chart of sightings per year with a range slider" width="100%"></td>
  </tr>
  <tr>
    <td width="30%">Change the colours of the paths, the heat map and the dots.</td>
    <td width="70%"><img src="docs/readme/edit-styles.png" alt="Edit Styles: colours for the path, the heat map grid and the seasonal dots" width="100%"></td>
  </tr>
  <tr>
    <td width="30%">See graph: sightings and whale days by month, above the ruler. Scroll, drag or click it to move through the year. It follows the ruler too.</td>
    <td width="70%"><img src="docs/readme/see-graph.png" alt="The month graph above the ruler on July: the July bar lit, the needle on July, the ruler below on Jul" width="100%"></td>
  </tr>
</table>

## Data sources

| Source | What it holds |
|---|---|
| **GBIF** | Orca occurrence records from many datasets |
| **OBIS** | Ocean biodiversity records |

Map tiles: © Stadia Maps © OpenMapTiles © OpenStreetMap contributors.

## Built with

| Area | Choice | Why |
|---|---|---|
| App | Next.js 15 (static export), React 19, TypeScript | The database is read at build time, so the live site is plain files on GitHub Pages. |
| Map | [MapLibre GL JS](https://maplibre.org/) 4.7 | The open-source fork of Mapbox GL JS, with the same API and no access token. Raster basemap tiles from Stadia Maps, OpenStreetMap and Thunderforest. Sightings, the heat grid and paths are GeoJSON layers drawn on the GPU. |
| Animation | [GSAP](https://gsap.com/) 3 | Play and seek tweens that move the year. |
| Charts | Hand-written SVG, with [d3-scale and d3-shape](https://d3js.org/) for the month graph | No chart library. The month graph loads only when See graph is first turned on. |
| Data | PostgreSQL 16 + PostGIS 3.4, a Bun ETL | Loads GBIF, routes weekly paths through water (A\*) and fails the build if a path crosses land. |
| Content | `content/story.json`, checked by `lib/story.ts` | Each month card is a versioned record (`id`, `version`, `status`, `updatedAt`), shaped for a headless CMS. See [the content model](docs/superpowers/specs/2026-12-06-story-cards-design.md). |
| Tests | Vitest, Testing Library, Playwright | See [Tests](#tests). |

## How it's built

A Next.js static export, a PostGIS database and a Bun ETL.
The database is only used at build time; the deployed site is plain files.

```mermaid
flowchart LR
  A[GBIF CSV] --> B[Bun ETL]
  B --> C[(PostGIS<br>sightings)]
  C --> D[Weekly paths<br>routed through water]
  C --> E[Next.js build]
  D --> E
  E --> F[Static page]
  G[OBIS API] -- weekly build --> H[OBIS map tiles<br>static files]
  H --> F
```

## Why it's interesting

**Sightings become paths.**
For each week with at least three sightings, Fin takes the centroid and keeps the real sighting nearest to it.
The ETL links these weekly points through water: A\* on a land mask of about 0.7 km cells, then straightened into a few runs.
It fails if any line still crosses land.

## Run locally

Needs Bun and Docker.

```bash
bun install
docker compose -f db/docker-compose.yml up -d db
export DATABASE_URL=postgres://fin:fin@localhost:5440/orca
bun run etl --source mock,gbif
bun run dev
```

Open http://localhost:3100.
`bun run build` writes the static site to `apps/web/out`.

## Data caveats

A sighting is where someone looked and reported an orca, not where orcas are.
More dots in a month or a place often means more observers, not more whales.
Paths join the weekly centre of those reports. They are not tracked movements.

GBIF records keep their own licences: CC BY-NC 4.0 (3,000), CC0 (1,084) and CC BY 4.0 (722), from 22 datasets.

Cite the data as:
GBIF.org (4 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.6yuqbr

OBIS records are fetched from the OBIS API once a week, when the site is rebuilt, and keep the licence of their dataset.

## Accessibility

- **Keyboard.** The month ruler is a `role="slider"`: arrow keys step a month, and it reads out the month and season (`aria-valuetext`). Every picker, sheet and dialog is a real button or dialog, with visible focus. Dialogs close on Escape.
- **Screen readers.** Each story-card chart has a hidden table of its twelve values, with the card's month marked. The year filter's bars are buttons labelled with the year and its count of sightings. The month graph is a pointer shortcut. The ruler is the keyboard and screen-reader way to move through the year.
- **Reduced motion.** `prefers-reduced-motion` turns off the map's camera flights, the ruler's seek animation and every CSS animation. Play only runs when the reader presses it.
- **Colour.** The heat map's presets get lighter at every step, with or without simulated deuteranopia. A unit test checks this, so the order reads from lightness alone. Season colours always appear with the season named in text.
- **Checked by.** Lighthouse Accessibility is 100. Playwright drives the ruler by keyboard.

## Performance

Lighthouse 12 on the production build, served locally, one run each. "Mobile" is Lighthouse's emulated mid-range phone, with the CPU slowed 4×. Scores move a few points between runs.

| Device | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| Desktop | 95 | 100 | 74 | 100 | 1.5 s | 0 ms | 0 |
| Mobile | 77 | 100 | 75 | 100 | 6.3 s | 40 ms | 0 |

First-load JavaScript is 172 kB. The month graph and its d3 modules load only when See graph is first turned on. The static site is 3.1 MB, plus about 8 MB of OBIS tile files, of which a visitor loads only the few in view.

OBIS sightings ship as pre-built map tiles, rebuilt weekly: over the same 15 map moves the browser makes 5 small requests (68 kB) where it used to make 13 calls to OBIS (1.1 MB). [Case study](docs/case-studies/obis-tiles.md).

On a phone the largest paint is the story card's photo, loaded from Wikimedia's servers. Third-party map tiles cost the Best Practices points.

<p>
  <img src="docs/readme/mobile-map.png" alt="The map page on a phone: GBIF sightings near Nanaimo, the intro card and the month ruler" width="260">
</p>

## Tests

CI runs on every push and pull request. It starts two PostGIS containers, runs all unit and ETL tests, loads the database and runs the end-to-end tests ([workflow](.github/workflows/ci.yml)).

- **Unit tests (Vitest):** the web app's data, map, story and graph logic, and its components.
- **ETL tests (Vitest):** loading, paths and water routing, against a test PostGIS on port 5441.
- **End to end (Playwright):** the assembled story in a real browser, from a preview build, and See graph moving the ruler and following it.

```bash
bun run test
bun run e2e
```

## Deploy

Every push to `main` builds the site and publishes it to GitHub Pages ([workflow](.github/workflows/pages.yml)).
The build loads a fresh PostGIS from the files in the repo, so `datasource/` and `etl/data/land-salish.geojson` must be committed.
It sets `NEXT_BASE_PATH=/fin` so the site works under `hcmtam.github.io/fin/`.

## Licence

- **Code:** MIT. See [LICENSE](LICENSE).
- **Data:** GBIF and OBIS records keep the licence of their source datasets
  (CC0, CC BY 4.0, CC BY-NC 4.0), not the code's licence. Cite the GBIF download when reusing them:
  GBIF.org (4 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.6yuqbr
- **Land outlines:** Natural Earth, public domain.
- **Map tiles:** © Stadia Maps, © OpenMapTiles, © OpenStreetMap contributors.
