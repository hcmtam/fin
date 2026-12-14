# Story cards: content shape and preview (short design)

## Why
Story cards should be credible, source-linked and, later, managed by an admin in an editor: content
picked per month, per season and per year, stored in the database as JSON, with every earlier
version kept so the admin can look back and compare variations.

## Now (this change)
- `docs/preview/story-cards.html`: a static preview of 16 drafted cards (12 months + 4 seasons).
- In the app (2026-12-07): `content/story.json` holds the 12 month cards and the chart series;
  `lib/story.ts` validates them; `StoryDeck` renders each with `StoryCardBody` (tabs, photo at the
  top of The orcas tab, chart, credits). Season cards stay in the preview only; the deck is by month.
  Credits past two open the About the data dialog, which lists every source and photo.

## Later (not built yet)
- Admin editor, database storage, version history, per-year cards, season cards in the app.

## Approaches
1. **Static preview with the cards as embedded JSON in the future stored shape** (picked). Content
   can be reviewed now and moved into the database later without reshaping.
2. Wire the new shape into the app now. Rejected: the user said the app doesn't need it yet.
3. Separate JSON file fetched by the preview. Rejected: `fetch` fails from `file://`, and the other
   previews are single files.

## Card content rules
- One primary source per card (NOAA Fisheries, DFO, or a peer-reviewed paper); a source label.
- Tabs, each at most 250 words: **The orcas** (first; what the whales themselves are doing),
  **The story** (the research or event), **Why it matters**, **See it** (a chart).
- Credits sit at the bottom of the card: the primary source, then the photo credit. When a card has
  more than two credits, the rest go to the toolbar's info button (About the data dialog), which
  lists every source, dataset and photo credit.
- Facts come from the sources as read, never from memory.
- A photo only where a free-licence image (public domain or CC0, from Wikimedia Commons) genuinely
  fits the card; otherwise no image and no placeholder.
- Seasons follow `lib/year.ts`: Winter Dec–Feb, Spring Mar–May, Summer Jun–Aug, Fall Sep–Nov.

## Card JSON (one version of one card)
```json
{
  "id": "month-08",
  "version": 1,
  "status": "draft",              // draft | published | archived
  "updatedAt": "2026-12-06",
  "period": { "kind": "month", "month": 8, "season": "fall", "year": null },
  "title": "September: A change on the menu",
  "subtitle": "One sentence with the main idea.",
  "sourceLabel": "Based on peer-reviewed research",
  "credits": [
    { "role": "primary", "publisher": "PLOS ONE", "title": "...", "authors": "Hanson et al.", "year": 2021, "url": "https://..." },
    { "role": "also", "publisher": "PeerJ", "title": "...", "authors": "Shields", "year": 2023, "url": "https://..." }
  ],
  "image": { "src": "https://...", "alt": "...", "credit": "...", "license": "Public domain", "page": "https://..." },  // or null
  "data": { "series": "srkwDays", "highlight": [8] },
  "tabs": [
    { "id": "orcas", "label": "The orcas", "body": "Plain text; blank line between paragraphs." },
    { "id": "story", "label": "The story", "body": "..." },
    { "id": "why", "label": "Why it matters", "body": "..." },
    { "id": "see", "label": "See it", "body": "...", "chart": true }
  ]
}
```
- `period.year: null` means "all years"; a number makes a card for one year, which wins over the
  all-years card for that month when both exist.
- `period.kind: "season"` uses `season` and leaves `month` null.

## Suggested storage later (builder's call)
- `story.card (id, period_kind, month, season, year)`: the slot.
- `story.card_version (card_id, version, content jsonb, status, created_by, created_at)`:
  append-only; publishing points the slot at one version; older versions stay readable.

## Data on the See it tab
- **SRKW whale days**: Southern Resident days present in the Salish Sea, monthly average 2018–2022
  (Shields 2023, Table 1).
- **GBIF orca records**: all orca records in fin's database (Canadian Salish Sea, 2019–2024). These
  include Bigg's killer whales, so they are not Southern Resident counts.
