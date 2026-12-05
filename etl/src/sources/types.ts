export type SightingRow = {
  source: string;
  sourceId: string;
  observedAt: Date;
  ecotype: string | null;
  pod: "J" | "K" | "L" | null;
  count: number | null;
  lon: number;
  lat: number;
};

export interface SourceAdapter {
  name: string;
  fetch(range: { from: Date; to: Date }): AsyncIterable<SightingRow>;
}
