import { describe, expect, it } from 'vitest'
import { setCustomTypes } from '../constants/activityTypes'
import { makeActivity } from '../test/factories'
import { availableYears, buildYearReview, defaultReviewYear } from './yearReview'
import type { Activity } from '../types'

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 19, 0).getTime()

describe('availableYears / defaultReviewYear', () => {
  const list = [makeActivity({ startTime: at(2024, 5, 1) }), makeActivity({ startTime: at(2026, 1, 1) }), makeActivity({ startTime: at(2024, 6, 1) })]

  it('lists distinct years, newest first', () => {
    expect(availableYears(list)).toEqual([2026, 2024])
  })

  it('defaults to this year when it has records', () => {
    expect(defaultReviewYear(list, new Date(2026, 11, 15))).toBe(2026)
  })

  it('falls back to the latest past year when this year is empty', () => {
    expect(defaultReviewYear(list, new Date(2025, 11, 15))).toBe(2024)
  })

  it('ignores future-only years and falls back to this year when nothing fits', () => {
    expect(defaultReviewYear([makeActivity({ startTime: at(2030, 1, 1) })], new Date(2026, 0, 1))).toBe(2026)
    expect(defaultReviewYear([], new Date(2026, 0, 1))).toBe(2026)
  })
})

describe('buildYearReview', () => {
  const shanghai = { province: '上海市', city: '上海市' }
  const list: Activity[] = [
    // 往年：上海已去过
    makeActivity({ id: 'old', startTime: at(2025, 3, 1), ...shanghai }),
    // 2026：1 月 3 日周六、1 月 5 日周一、8 月 15 日周六、8 月 16 日周日、8 月 20 日周四
    makeActivity({ id: 'a', title: '第一场', type: 'exhibition', startTime: at(2026, 1, 3), rating: 4, ...shanghai, locationName: '上海博物馆', latitude: 31.2284, longitude: 121.4753, photos: ['p-a'] }),
    makeActivity({ id: 'b', title: '剧场', type: 'performance', startTime: at(2026, 1, 5), rating: 5, ...shanghai, locationName: '上海大剧院', latitude: 31.23, longitude: 121.47 }),
    makeActivity({ id: 'c', title: '再去博物馆', type: 'exhibition', startTime: at(2026, 8, 15), rating: 5, ...shanghai, locationName: '上海博物馆', latitude: 31.2284, longitude: 121.4753, photos: ['p-c1', 'p-c2'] }),
    makeActivity({ id: 'd', title: '成都', type: 'sightseeing', startTime: at(2026, 8, 16), rating: 0, province: '四川省', city: '成都市', locationName: '宽窄巷子', latitude: 30.67, longitude: 104.05 }),
    makeActivity({ id: 'e', title: '最后一场', type: 'exhibition', startTime: at(2026, 8, 20), rating: 3, province: '四川省', city: '成都市', locationName: '手写地点', latitude: null, longitude: null }),
    // 下一年不计入
    makeActivity({ id: 'next', startTime: at(2027, 1, 1), province: '北京市', city: '北京市' }),
  ]
  const r = buildYearReview(list, 2026)

  it('counts records, cities, provinces and places for the year only', () => {
    expect(r.total).toBe(5)
    expect(r.cities).toBe(2)
    expect(r.provinces).toBe(2)
    expect(r.places).toBe(4) // 上海博物馆 ×2 合并
  })

  it('builds the monthly distribution and busiest month', () => {
    expect(r.monthly).toEqual([2, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0])
    expect(r.busiestMonths).toEqual([7])
    expect(r.busiestCount).toBe(3)
  })

  it('reports ties for busiest month', () => {
    const tie = buildYearReview([makeActivity({ startTime: at(2026, 3, 1) }), makeActivity({ startTime: at(2026, 9, 1) })], 2026)
    expect(tie.busiestMonths).toEqual([2, 8])
    expect(tie.busiestCount).toBe(1)
  })

  it('ranks types by count, keeping built-in order for ties', () => {
    expect(r.types.map((t) => [t.value, t.count])).toEqual([
      ['exhibition', 3],
      ['performance', 1],
      ['sightseeing', 1],
    ])
  })

  it('finds the most visited place (only when visited more than once)', () => {
    expect(r.topPlace).toEqual({ name: '上海博物馆', count: 2, coord: expect.any(String) })
    expect(buildYearReview([makeActivity({ startTime: at(2026, 1, 1) })], 2026).topPlace).toBeNull()
  })

  it('merges places without coordinates by name', () => {
    const manual = { locationName: '家门口书店', latitude: null, longitude: null }
    const res = buildYearReview([makeActivity({ startTime: at(2026, 1, 1), ...manual }), makeActivity({ startTime: at(2026, 2, 1), ...manual })], 2026)
    expect(res.topPlace).toEqual({ name: '家门口书店', count: 2, coord: null })
  })

  it('lists the top-rated records, newest first, at most 3', () => {
    expect(r.topRated.map((a) => a.id)).toEqual(['c', 'b'])
    const many = Array.from({ length: 5 }, (_, i) => makeActivity({ rating: 5, startTime: at(2026, 1, i + 1) }))
    expect(buildYearReview(many, 2026).topRated).toHaveLength(3)
  })

  it('has no top-rated records when nothing is rated', () => {
    expect(buildYearReview([makeActivity({ rating: 0, startTime: at(2026, 1, 1) })], 2026).topRated).toEqual([])
  })

  it('finds the first and last records; last is null with a single record', () => {
    expect(r.first?.id).toBe('a')
    expect(r.last?.id).toBe('e')
    const single = buildYearReview([makeActivity({ startTime: at(2026, 1, 1) })], 2026)
    expect(single.first).not.toBeNull()
    expect(single.last).toBeNull()
  })

  it('computes the weekend share', () => {
    expect(r.weekendShare).toBeCloseTo(3 / 5)
  })

  it('lists provinces visited for the first time this year', () => {
    expect(r.newProvinces).toEqual([{ name: '四川省', count: 2 }])
  })

  it('builds the photo wall from each record’s first photo, newest first', () => {
    expect(r.photos.map((p) => p.src)).toEqual(['p-c1', 'p-a'])
    const many = Array.from({ length: 12 }, (_, i) => makeActivity({ photos: [`p${i}`], startTime: at(2026, 1, i + 1) }))
    expect(buildYearReview(many, 2026).photos).toHaveLength(9)
  })

  it('returns an empty review for a year without records', () => {
    const empty = buildYearReview(list, 2020)
    expect(empty).toMatchObject({ total: 0, cities: 0, provinces: 0, places: 0, busiestMonths: [], busiestCount: 0, types: [], topPlace: null, topRated: [], first: null, last: null, weekendShare: 0, newProvinces: [], photos: [] })
  })
})

describe('同行人与标签', () => {
  it('取当年一起去得最多的同行人和用得最多的标签，不计往年', () => {
    const records = [
      makeActivity({ startTime: at(2025, 5, 1), companions: ['小红'], tags: ['旧'] }),
      makeActivity({ startTime: at(2025, 6, 1), companions: ['小红'], tags: ['旧'] }),
      makeActivity({ startTime: at(2026, 1, 1), companions: ['小明', '小红'], tags: ['二刷'] }),
      makeActivity({ startTime: at(2026, 2, 1), companions: ['小明'], tags: ['二刷', '约会'] }),
    ]
    const r = buildYearReview(records, 2026)
    expect(r.topCompanion).toEqual({ name: '小明', count: 2 })
    expect(r.topTag).toEqual({ name: '二刷', count: 2 })
  })

  it('没有填写时为 null', () => {
    const r = buildYearReview([makeActivity({ startTime: at(2026, 1, 1) })], 2026)
    expect(r.topCompanion).toBeNull()
    expect(r.topTag).toBeNull()
  })
})

describe('自定义类型', () => {
  it('计入类型分布；已删除的类型计入「其他」，总数一致', () => {
    setCustomTypes([{ id: 'c-1', label: '演唱会', icon: '🎤', color: '#e6a23c', createdAt: 1, updatedAt: 1 }])
    try {
      const r = buildYearReview(
        [
          makeActivity({ startTime: at(2026, 1, 1), type: 'c-1' }),
          makeActivity({ startTime: at(2026, 1, 2), type: 'c-1' }),
          makeActivity({ startTime: at(2026, 1, 3), type: 'c-gone' }),
        ],
        2026,
      )
      expect(r.types.map((t) => [t.value, t.count])).toEqual([
        ['c-1', 2],
        ['other', 1],
      ])
    } finally {
      setCustomTypes([])
    }
  })
})
