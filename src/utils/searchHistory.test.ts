import { describe, expect, it, vi } from 'vitest'
import { MAX_SEARCH_HISTORY, addSearchHistory, clearSearchHistory, loadSearchHistory } from './searchHistory'

describe('search history', () => {
  it('starts empty', () => {
    expect(loadSearchHistory()).toEqual([])
  })

  it('keeps the newest first and moves repeats to the front', () => {
    addSearchHistory('上海')
    addSearchHistory('话剧')
    expect(addSearchHistory('上海')).toEqual(['上海', '话剧'])
    expect(loadSearchHistory()).toEqual(['上海', '话剧'])
  })

  it('trims, collapses whitespace and ignores blank queries', () => {
    addSearchHistory('  上海   话剧 ')
    expect(addSearchHistory('   ')).toEqual(['上海 话剧'])
  })

  it(`keeps at most ${MAX_SEARCH_HISTORY} entries`, () => {
    for (let i = 0; i < MAX_SEARCH_HISTORY + 3; i++) addSearchHistory(`q${i}`)
    const list = loadSearchHistory()
    expect(list).toHaveLength(MAX_SEARCH_HISTORY)
    expect(list[0]).toBe(`q${MAX_SEARCH_HISTORY + 2}`)
  })

  it('clears', () => {
    addSearchHistory('上海')
    clearSearchHistory()
    expect(loadSearchHistory()).toEqual([])
    expect(localStorage.getItem('ji-yi-search-history')).toBeNull()
  })

  it('ignores corrupted or tampered storage', () => {
    localStorage.setItem('ji-yi-search-history', '{not json')
    expect(loadSearchHistory()).toEqual([])
    localStorage.setItem('ji-yi-search-history', JSON.stringify({ a: 1 }))
    expect(loadSearchHistory()).toEqual([])
    localStorage.setItem('ji-yi-search-history', JSON.stringify(['ok', 1, null, '  ']))
    expect(loadSearchHistory()).toEqual(['ok'])
  })

  it('does not throw when storage is unavailable', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(() => addSearchHistory('上海')).not.toThrow()
  })
})
