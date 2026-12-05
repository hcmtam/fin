import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SightingRow, SourceAdapter } from "./types";

// A GBIF "simple CSV" occurrence download, exported by hand into datasource/.
export const DEFAULT_GBIF_FILE = fileURLToPath(
  new URL("../../../datasource/Orcinus orca Observation.csv", import.meta.url),
);

// Salish Sea plus the approaches to it (Strait of Juan de Fuca, Johnstone Strait).
export const SALISH_BOX = { minLon: -125.5, maxLon: -122, minLat: 47, maxLat: 50.8 };
// Records placed less precisely than this are dropped; a missing value is kept.
export const MAX_UNCERTAINTY_M = 1000;

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f !== ""));
}

/** GBIF eventDate: a date, a local date-time without a zone, or a range "a/b" (first part wins). */
export function parseEventDate(v: string): Date | null {
  const s = v.trim().split("/")[0] ?? "";
  if (!s) return null;
  let iso = s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) iso = `${s}T12:00:00Z`;
  else if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) iso = `${s}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

const num = (v: string | undefined) => (v === undefined || v.trim() === "" ? null : Number(v));

export function gbifRows(text: string, range: { from: Date; to: Date }): SightingRow[] {
  const [header, ...body] = parseCsv(text.replace(/^﻿/, ""));
  if (!header) return [];
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`GBIF file is missing the ${name} column`);
    return i;
  };
  const [iId, iLat, iLon, iUnc, iDate] = [
    col("occurrenceID"),
    col("decimalLatitude"),
    col("decimalLongitude"),
    col("coordinateUncertaintyInMeters"),
    col("eventDate"),
  ];
  const seen = new Set<string>();
  const out: SightingRow[] = [];
  for (const r of body) {
    const id = r[iId]?.trim();
    const lat = num(r[iLat]);
    const lon = num(r[iLon]);
    const unc = num(r[iUnc]);
    const observedAt = parseEventDate(r[iDate] ?? "");
    if (!id || seen.has(id) || lat === null || lon === null || !observedAt) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (lon < SALISH_BOX.minLon || lon > SALISH_BOX.maxLon || lat < SALISH_BOX.minLat || lat > SALISH_BOX.maxLat) continue;
    if (unc !== null && !(unc <= MAX_UNCERTAINTY_M)) continue;
    if (observedAt < range.from || observedAt >= range.to) continue;
    seen.add(id);
    // GBIF says nothing about pod or ecotype, so neither is guessed.
    out.push({ source: "gbif", sourceId: id, observedAt, ecotype: null, pod: null, count: null, lon, lat });
  }
  return out;
}

export function gbifAdapter(file: string = DEFAULT_GBIF_FILE): SourceAdapter {
  return {
    name: "gbif",
    async *fetch(range) {
      yield* gbifRows(readFileSync(file, "utf8"), range);
    },
  };
}
