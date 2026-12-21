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
| **GBIF** | 1,867 orca records from many datasets, Canadian Salish Sea, 2019 to November 2026 |
| **OBIS** | Ocean biodiversity records: every orca record worldwide, from 1758 to 2026. The latest five years show first. |

Map tiles: © Stadia Maps © OpenMapTiles © OpenStreetMap contributors.

## Built with

| Area | Choice | Why |
|---|---|---|
| App | Next.js 15 (static export), React 19, TypeScript | The database is read at build time, so the live site is plain files on GitHub Pages. |
| Map | [MapLibre GL JS](https://maplibre.org/) 4.7 | The open-source fork of Mapbox GL JS, with the same API and no access token. Raster basemap tiles from Stadia Maps, OpenStreetMap and Thunderforest. Sightings, the heat grid and paths are GeoJSON layers drawn on the GPU. |
| Animation | [GSAP](https://gsap.com/) 3 | Play and seek tweens that move the year. |
| Charts | Hand-written SVG, with [d3-scale and d3-shape](https://d3js.org/) for the month graph | No chart library. The month graph loads only when See graph is first turned on. |
| Data | PostgreSQL 16 + PostGIS 3.4, a Bun ETL | Loads GBIF, routes weekly paths through water (A\*) and fails the build if a path crosses land. |
| Content | `content/story.json`, checked by `lib/story.ts` | Each month card is a versioned record (`id`, `version`, `status`, `updatedAt`), shaped for a headless CMS. |
| Tests | Vitest, Testing Library, Playwright | See [Tests](#tests). |

## How it's built

A Next.js static export, a PostGIS database and a Bun ETL.
The database is only used at build time; the deployed site is plain files.
Every push to `main` loads a fresh PostGIS from the files in the repo, builds the site and publishes it to GitHub Pages ([workflow](.github/workflows/pages.yml)).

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
The ETL links these weekly points through water with A\* on two land masks.
The first has cells of about 0.7 km, with land grown by one cell so the path keeps off the shore.
The second has cells half that size, and every cell a coastline passes through counts as land, so a path can't cut across a narrow island.
A route on the finer mask replaces the first only if it is at least 1.5 times shorter.
Short out-and-back spikes are folded away, and turns of 20° or more are rounded into curves, unless the curve would touch land.
The build fails if any line still crosses land.

On 2019–2024 data these changes took land crossings from 3 to 0, cut the path from 2,604 km to 1,818 km, and left no turn sharper than 52° (there had been 43 turns over 90°).
[Case study](docs/case-studies/coastline.md).

**The map follows the sightings.**
Each month, the map centres at zoom 10 on where that month's sightings are densest: the 3 × 3 block of 0.1° cells (about 11 × 7 km each) with the most sightings.
A lone sighting far from the rest can't pull the map away.
When the next month's busiest area is still near the middle of the screen, the map stays where it is.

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

`bun install` also turns on a pre-commit hook (`.githooks/pre-commit`).
It runs `bun run check`, which lints and typechecks the web app and typechecks the ETL.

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
  <a href="docs/readme/mobile-demo.mp4">
    <img src="docs/readme/mobile-demo.webp" alt="Demo on a phone: tapping the month ruler from January to May as the map moves to each month's sightings and the story card changes, then the May card's See it tab" width="260">
  </a>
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

## Licence

- **Code:** MIT. See [LICENSE](LICENSE).
- **Data:** GBIF and OBIS records keep the licence of their source datasets
  (CC0, CC BY 4.0, CC BY-NC 4.0), not the code's licence. Cite the GBIF download when reusing them:
  GBIF.org (4 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.6yuqbr
- **Land outlines:** Natural Earth, public domain.
- **Map tiles:** © Stadia Maps, © OpenMapTiles, © OpenStreetMap contributors.
