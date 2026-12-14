import type { SourceInfo } from './sources'

const SRKW = 'Southern Resident'

/**
 * The illustrative source: made-up J, K and L pod paths and sightings (etl/src/sources/mock.ts).
 * For development and preview only; production builds leave it out (lib/dataMode).
 */
export const MOCK_SOURCE: SourceInfo = {
  id: 'mock',
  name: 'Illustrative',
  color: '#ffffff',
  badge: 'Illustrative data',
  groups: [
    { id: 'J', name: 'J pod', family: SRKW, color: '#ffffff' },
    { id: 'K', name: 'K pod', family: SRKW, color: '#ff6f9a' },
    { id: 'L', name: 'L pod', family: SRKW, color: '#b28cff' },
  ],
}
