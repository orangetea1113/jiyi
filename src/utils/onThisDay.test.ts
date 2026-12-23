import { beforeEach, describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { findOnThisDay, hideOnThisDayToday, isOnThisDayHidden } from './onThisDay'

const at = (y: number, m: number, d: number, h = 19) => new Date(y, m - 1, d, h).getTime()

describe('findOnThisDay', () => {
  const today = new Date(2026, 11, 22, 9)

  it('只返回往年同月同日的记录，按几年前分组，近的在前', () => {
    const a = makeActivity({ title: '一年前', startTime: at(2025, 12, 22) })
    const b = makeActivity({ title: '三年前', startTime: at(2023, 12, 22) })
    const groups = findOnThisDay(
      [
        b,
        a,
        makeActivity({ title: '今年今天', startTime: at(2026, 12, 22) }),
        makeActivity({ title: '前一天', startTime: at(2025, 12, 21) }),
        makeActivity({ title: '别的月份', startTime: at(2025, 11, 22) }),
      ],
      today,
    )
    expect(groups.map((g) => [g.yearsAgo, g.year, g.items.map((i) => i.title)])).toEqual([
      [1, 2025, ['一年前']],
      [3, 2023, ['三年前']],
    ])
  })

  it('同一年的多条按时间先后排列', () => {
    const late = makeActivity({ title: '晚上', startTime: at(2024, 12, 22, 20) })
    const early = makeActivity({ title: '上午', startTime: at(2024, 12, 22, 10) })
    expect(findOnThisDay([late, early], today)[0].items.map((i) => i.title)).toEqual(['上午', '晚上'])
  })

  it('没有记录时返回空数组', () => {
    expect(findOnThisDay([], today)).toEqual([])
  })

  it('平年 2 月 28 日带上闰年 2 月 29 日的记录', () => {
    const leap = makeActivity({ title: '闰日', startTime: at(2024, 2, 29) })
    const same = makeActivity({ title: '28 日', startTime: at(2025, 2, 28) })
    const groups = findOnThisDay([leap, same], new Date(2027, 1, 28))
    expect(groups.map((g) => g.items[0].title)).toEqual(['28 日', '闰日'])
  })

  it('闰年 2 月 28 日不带 29 日的记录，29 日当天才显示', () => {
    const leap = makeActivity({ title: '闰日', startTime: at(2024, 2, 29) })
    expect(findOnThisDay([leap], new Date(2028, 1, 28))).toEqual([])
    expect(findOnThisDay([leap], new Date(2028, 1, 29))[0].yearsAgo).toBe(4)
  })
})

describe('今天不再显示', () => {
  beforeEach(() => localStorage.clear())

  it('只隐藏当天，第二天恢复', () => {
    const today = new Date(2026, 11, 22, 9)
    expect(isOnThisDayHidden(today)).toBe(false)
    hideOnThisDayToday(today)
    expect(isOnThisDayHidden(new Date(2026, 11, 22, 23, 59))).toBe(true)
    expect(isOnThisDayHidden(new Date(2026, 11, 23, 0, 1))).toBe(false)
  })
})
