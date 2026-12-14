import { describe, expect, it } from 'vitest'
import { dataMode, sourcesFor } from './dataMode'

describe('dataMode', () => {
  it('follows FIN_DATA when set', () => {
    expect(dataMode('real', 'development')).toBe('real')
    expect(dataMode('dev', 'production')).toBe('dev')
  })

  it('defaults to dev under `next dev` and to real for every build', () => {
    expect(dataMode(undefined, 'development')).toBe('dev')
    expect(dataMode(undefined, 'production')).toBe('real')
    expect(dataMode(undefined, undefined)).toBe('real')
    expect(dataMode('', 'production')).toBe('real')
  })

  it('refuses any other value, rather than guess', () => {
    expect(() => dataMode('prod', 'production')).toThrow(/FIN_DATA must be "real" or "dev"/)
  })
})

describe('sourcesFor', () => {
  it('leaves the illustrative source out of a real build', () => {
    expect(sourcesFor('real').map((s) => s.id)).toEqual(['gbif', 'obis'])
  })

  it('puts the illustrative source first in a dev build', () => {
    expect(sourcesFor('dev').map((s) => s.id)).toEqual(['mock', 'gbif', 'obis'])
  })
})
