import type { FeatureCollection, LineString } from 'geojson'
import type { ExpressionSpecification } from 'maplibre-gl'
import { drawnSegments, seasonMonths, type PathNode } from './year'

/** The whole year's path per track, in the order given (drawn faint and dashed under the progress line). */
export function fullCollection(nodes: Record<string, PathNode[]>, ids: string[]): FeatureCollection<LineString, { pod: string }> {
  return {
    type: 'FeatureCollection',
    features: ids
      .filter((id) => (nodes[id]?.length ?? 0) > 1)
      .map((pod) => ({
        type: 'Feature',
        properties: { pod },
        geometry: {
          type: 'LineString',
          coordinates: [...nodes[pod]!].sort((a, b) => a.week - b.week).map((n) => [n.lon, n.lat]),
        },
      })),
  }
}

/** The path drawn at time t, one feature per solid/inferred run; with `from`, only from there on. */
export function drawnCollection(
  nodes: Record<string, PathNode[]>,
  ids: string[],
  t: number,
  from?: number,
): FeatureCollection<LineString, { pod: string; inferred: boolean }> {
  return {
    type: 'FeatureCollection',
    features: ids.flatMap((pod) =>
      drawnSegments(nodes[pod] ?? [], t, from)
        .filter((s) => s.coords.length > 1)
        .map((s) => ({
          type: 'Feature' as const,
          properties: { pod, inferred: s.inferred },
          geometry: { type: 'LineString' as const, coordinates: s.coords },
        })),
    ),
  }
}

/** Sightings in the ruler's season, for the visible groups; sightings with no group always show. */
export const dotsFilter = (t: number, groups: string[]) =>
  [
    'all',
    ['in', ['get', 'm'], ['literal', seasonMonths(t)]],
    ['any', ['==', ['typeof', ['get', 'pod']], 'null'], ['in', ['get', 'pod'], ['literal', groups]]],
  ] as unknown as ExpressionSpecification // 'typeof' is missing from the style-spec types
