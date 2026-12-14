import { describe, expect, it } from 'vitest'
import { clearLegacyStore, readLegacyStore } from './legacy'
import { MOCK_ACTIVITIES } from '../data/mockData'
import { makeActivity } from '../test/factories'

const KEY = 'ji-yi-store'
const saveLegacy = (activities: unknown, version: number) =>
  localStorage.setItem(KEY, JSON.stringify({ state: { activities }, version }))

describe('readLegacyStore', () => {
  it('returns null when there is no legacy data or it is corrupt', () => {
    expect(readLegacyStore()).toBeNull()
    localStorage.setItem(KEY, '{not json')
    expect(readLegacyStore()).toBeNull()
    localStorage.setItem(KEY, JSON.stringify({ state: {} }))
    expect(readLegacyStore()).toBeNull()
  })

  it('returns v2 records as-is', () => {
    const records = [makeActivity(), makeActivity()]
    saveLegacy(records, 2)
    expect(readLegacyStore()).toEqual(records)
  })

  it('migrates v1: keeps user records with province/city filled, replaces old demo data', () => {
    const { province: _p, city: _c, ...v1Record } = makeActivity({ id: 'user-1' })
    saveLegacy([v1Record, { ...v1Record, id: 'mock-001' }], 1)

    const result = readLegacyStore()!
    expect(result[0]).toEqual({ ...v1Record, province: null, city: null })
    expect(result.slice(1)).toEqual(MOCK_ACTIVITIES)
  })

  it('clearLegacyStore removes the key', () => {
    saveLegacy([], 2)
    clearLegacyStore()
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})
