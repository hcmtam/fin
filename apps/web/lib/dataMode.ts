import { SOURCES, type SourceInfo } from './sources'
import { MOCK_SOURCE } from './sources.mock'

/**
 * Which data a build shows. 'real' (production): only real sources. 'dev' (development and
 * preview): the illustrative source as well. Set with FIN_DATA=real|dev; unset, `next dev` is
 * 'dev' and every build is 'real', so a deployed site never carries mock data by accident.
 * Build time only: the client gets the chosen source list, never this module.
 */
export type DataMode = 'real' | 'dev'

export function dataMode(env: string | undefined = process.env.FIN_DATA, nodeEnv: string | undefined = process.env.NODE_ENV): DataMode {
  if (env === 'real' || env === 'dev') return env
  if (env) throw new Error(`FIN_DATA must be "real" or "dev", not "${env}"`)
  return nodeEnv === 'development' ? 'dev' : 'real'
}

/** Every source a build of this mode may offer, in picker order. */
export const sourcesFor = (mode: DataMode): SourceInfo[] => (mode === 'dev' ? [MOCK_SOURCE, ...SOURCES] : SOURCES)
