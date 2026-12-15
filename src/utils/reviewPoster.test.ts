import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { buildYearReview } from './yearReview'
import { fitText, posterContent, posterHeight } from './reviewPoster'

const at = (m: number, d: number) => new Date(2026, m - 1, d, 19).getTime()
/** 每个字符宽 10（emoji 也按一个字符算） */
const measure = (s: string) => Array.from(s).length * 10

describe('fitText', () => {
  it('keeps text that fits', () => {
    expect(fitText('上海大剧院', 50, measure)).toBe('上海大剧院')
  })

  it('truncates with an ellipsis to the longest prefix that fits', () => {
    expect(fitText('上海大剧院歌剧魅影', 50, measure)).toBe('上海大剧…')
  })

  it('never splits an emoji in half', () => {
    expect(fitText('🎭🎭🎭🎭', 30, measure)).toBe('🎭🎭…')
  })

  it('falls back to just the ellipsis when nothing fits', () => {
    expect(fitText('上海', 5, measure)).toBe('…')
  })
})

describe('posterContent', () => {
  const place = { locationName: '上海图书馆', latitude: 31.2069, longitude: 121.4441, province: '上海市', city: '上海市' }
  const list = [
    makeActivity({ startTime: at(3, 1), type: 'exhibition', rating: 5, title: '最高分展览', photos: ['p1'], ...place }),
    makeActivity({ startTime: at(3, 8), type: 'exhibition', rating: 3, photos: ['p2'], ...place }),
    makeActivity({ startTime: at(8, 1), type: 'performance', rating: 0, photos: ['p3'] }),
    makeActivity({ startTime: at(9, 1), type: 'escape_room', photos: ['p4'] }),
    makeActivity({ startTime: at(10, 1), type: 'sightseeing' }),
  ]
  const c = posterContent(buildYearReview(list, 2026))

  it('summarizes totals and the busiest month', () => {
    expect(c.total).toBe(5)
    expect(c.kpis).toEqual([
      { label: '城市', value: 1 },
      { label: '省份', value: 1 },
      { label: '地点', value: 2 },
    ])
    expect(c.monthlyCaption).toBe('最忙 3月 · 2 场')
  })

  it('keeps only the top 3 types and 3 photos', () => {
    expect(c.topTypes.map((t) => t.label)).toEqual(['展览', '演出', '密室'])
    expect(c.photos).toEqual(['p4', 'p3', 'p2'])
  })

  it('lists up to 3 highlights in priority order', () => {
    expect(c.highlights.map((h) => h.label)).toEqual(['最常去', '评分最高', '新点亮'])
    // 其余 3 条用测试工厂的默认地点「上海博物馆」，去了 3 次
    expect(c.highlights[0].text).toBe('上海博物馆（3 次）')
  })

  it('fills in the weekend share when there are few highlights', () => {
    const single = posterContent(buildYearReview([makeActivity({ startTime: at(1, 3), rating: 0, province: null, city: null })], 2026))
    expect(single.highlights.map((h) => h.label)).toEqual(['周末出门'])
    expect(single.highlights[0].text).toBe('100% 的活动在周末') // 2026-01-03 是周六
  })

  it('lists every busiest month on a tie', () => {
    const tie = posterContent(buildYearReview([makeActivity({ startTime: at(2, 1) }), makeActivity({ startTime: at(5, 1) })], 2026))
    expect(tie.monthlyCaption).toBe('最忙 2月、5月 · 1 场')
  })

  it('grows the poster for photos and extra rows', () => {
    const withPhotos = posterHeight(c)
    const noPhotos = posterHeight({ ...c, photos: [] })
    const fewerRows = posterHeight({ ...c, photos: [], topTypes: c.topTypes.slice(0, 1), highlights: [] })
    expect(withPhotos).toBeGreaterThan(noPhotos)
    expect(noPhotos).toBeGreaterThan(fewerRows)
  })
})
