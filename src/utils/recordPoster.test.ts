import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { formatPosterDate, recordPosterContent } from './recordPoster'

const at = (m: number, d: number, h = 19) => new Date(2026, m - 1, d, h).getTime()
const ALL = { note: true, companions: true }

describe('formatPosterDate', () => {
  it('includes the weekday and time', () => {
    expect(formatPosterDate(new Date(2026, 7, 18, 9, 5).getTime())).toBe('2026年8月18日 周二 09:05')
  })
})

describe('recordPosterContent', () => {
  const a = makeActivity({
    title: '古埃及特展',
    type: 'exhibition',
    startTime: at(8, 15),
    locationName: '上海博物馆',
    companions: ['小林', '小王'],
    note: '  很震撼  ',
    rating: 5,
    cost: 120,
    photos: ['p1', 'p2'],
  })

  it('fills in the fields shown on the ticket', () => {
    const c = recordPosterContent(a, [a], ALL)
    expect(c).toMatchObject({
      title: '古埃及特展',
      type: { label: '展览', icon: '🖼️' },
      date: '2026年8月15日 周六 19:00',
      place: '上海博物馆',
      companions: '和 小林、小王',
      rating: 5,
      note: '很震撼',
      photo: 'p1',
    })
    // 花费不上分享图
    expect(JSON.stringify(c)).not.toContain('120')
  })

  it('adds a line per filled-in type field', () => {
    const show = makeActivity({
      type: 'performance',
      details: { performance: { genre: 'musical', cast: ['甲', '乙'], seat: '一楼 5 排' } },
    })
    expect(recordPosterContent(show, [show], ALL).details).toEqual(['🌟  甲、乙', '💺  一楼 5 排'])
    expect(recordPosterContent(a, [a], ALL).details).toEqual([])
  })

  it('hides the note and companions when turned off', () => {
    const c = recordPosterContent(a, [a], { note: false, companions: false })
    expect(c.note).toBe('')
    expect(c.companions).toBe('')
  })

  it('falls back to the city when there is no place name', () => {
    const b = makeActivity({ locationName: '', city: '杭州市' })
    expect(recordPosterContent(b, [b], ALL).place).toBe('杭州市')
  })

  it('has no photo when the record has none', () => {
    const b = makeActivity({ photos: [] })
    expect(recordPosterContent(b, [b], ALL).photo).toBeNull()
  })

  it('numbers the record among all records and among its type, by time', () => {
    const earlierShow = makeActivity({ type: 'performance', startTime: at(8, 1) })
    const earlierExpo = makeActivity({ type: 'exhibition', startTime: at(8, 10) })
    const laterExpo = makeActivity({ type: 'exhibition', startTime: at(9, 1) })
    const c = recordPosterContent(a, [laterExpo, a, earlierShow, earlierExpo], ALL)
    expect(c.number).toBe(3)
    expect(c.typeOrdinal).toBe('第 2 次展览')
  })

  it('breaks ties at the same time by creation order', () => {
    const first = makeActivity({ startTime: at(8, 15), createdAt: 1 })
    const second = makeActivity({ startTime: at(8, 15), createdAt: 2 })
    expect(recordPosterContent(first, [second, first], ALL).number).toBe(1)
    expect(recordPosterContent(second, [second, first], ALL).number).toBe(2)
  })

  it('leaves out the type ordinal for 其他, including unknown types', () => {
    const other = makeActivity({ type: 'other' })
    const gone = makeActivity({ type: 'c-deleted' })
    expect(recordPosterContent(other, [other], ALL).typeOrdinal).toBe('')
    expect(recordPosterContent(gone, [gone, other], ALL).typeOrdinal).toBe('')
  })
})
