import { describe, expect, it } from 'vitest'
import { START_T, createYearStore, yearStore } from './yearStore'

describe('yearStore', () => {
  it('the app opens in mid-January, with the needle on the Jan label', () => {
    expect(START_T).toBe(0.5)
    expect(yearStore.get()).toBe(START_T)
  })

  it('a new store starts where it is told, wrapping round the year', () => {
    expect(createYearStore().get()).toBe(0)
    expect(createYearStore(12.5).get()).toBe(0.5)
  })
})
