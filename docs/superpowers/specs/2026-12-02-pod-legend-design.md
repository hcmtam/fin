# Pod legend: design (small change)

**Why:** there are three pods (J, K, L), and the reader should be able to follow one or compare two. They can hide any pod from the map.

**Agreed in preview** (`docs/preview/pod-filter.html`):
- Top-left, just below the Fin title. There is no background or border, and a soft text shadow keeps the text readable.
- Each row shows the pod's orca icon (ringed in the pod's colour) and the name "J pod" / "K pod" / "L pod". No counts.
- Clicking a row shows or hides that pod. Hidden rows are dimmed.
- There is no colour picker here. Colours will be set in Settings later. The legend and map already read the saved colours from localStorage key `fin.podColors.v1`, falling back to `POD_COLORS`.

**Approaches considered**
1. *Chosen:* `FinStory` holds the visibility and colour state and passes both to `PodLegend` and `FinMap`. The map toggles each pod's layers and markers, and adds a pod clause to the dots and glow filters.
2. Use a global store, like `yearStore`. Rejected: there's no high-frequency update to justify it, and plain props are simpler.
3. Draw the legend inside MapLibre as a control. Rejected: it's harder to style like the preview and to test.

**Builder's calls:**
- Visibility resets on reload; only colours are saved.
- Rows are `<button aria-pressed>`.
- Saved colours load after mount, so the static HTML matches the first render.
- Invalid saved values are ignored.
