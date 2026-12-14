import { describe, expect, it } from 'vitest'
import { coordKey } from './location'

describe('coordKey', () => {
  it('rounds to 3 decimals so nearby points share a key', () => {
    expect(coordKey({ latitude: 31.23124, longitude: 121.45341 })).toBe('31.231,121.453')
    expect(coordKey({ latitude: 31.23119, longitude: 121.45338 })).toBe('31.231,121.453')
  })

  it('distinguishes far-apart points', () => {
    expect(coordKey({ latitude: 31.231, longitude: 121.453 })).not.toBe(
      coordKey({ latitude: 39.904, longitude: 116.407 }),
    )
  })

  it('returns null when either coordinate is missing', () => {
    expect(coordKey({ latitude: null, longitude: 121.4 })).toBeNull()
    expect(coordKey({ latitude: 31.2, longitude: null })).toBeNull()
  })
})
