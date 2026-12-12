<h1 align="center">Fin</h1>

<p align="center">
  <img src="docs/readme/icon.svg" alt="Fin app icon" width="200">
</p>

<p align="center">A year of orca sightings, month by month.</p>

<p align="center">Follow orcas through the Salish Sea across four seasons.</p>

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
</table>

## Data sources

| Source | What it holds |
|---|---|
| **GBIF** | Orca occurrence records from many datasets |
| **OBIS** | Ocean biodiversity records |

Map tiles: © Stadia Maps © OpenMapTiles © OpenStreetMap contributors.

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
  G[OBIS API] -. live, in the browser .-> F
```

## Why it's interesting

**Sightings become paths.**
For each week with at least three sightings, Fin takes the centroid and keeps the real sighting nearest to it.
The ETL links these weekly points through water: A\* on a land mask of about 0.7 km cells, then straightened into a few runs.
It fails if any line still crosses land.

**Mock data stays out of production.**
Pod paths for development come from an illustrative mock source.
A production build reads only the real sources, so mock rows never reach the page, even when they are in the database.
`FIN_DATA=dev` includes them for previews and tests.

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
GBIF.org (2026) GBIF Occurrence Download, *Orcinus orca*. https://doi.org/10.15468/dl.XXXXXX
<!-- TODO: replace XXXXXX with the DOI from the GBIF download page -->

OBIS records are fetched live and keep the licence of their dataset.

## Tests

- **Unit tests (Vitest):** the web app's data, map and story logic, and its components.
- **ETL tests (Vitest):** loading, paths and water routing, against a test PostGIS on port 5441.
- **End to end (Playwright):** the assembled story in a real browser, from a preview build.

```bash
bun run test
bun run e2e
```
