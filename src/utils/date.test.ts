import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDateForFile,
  formatMonthParam,
  groupByMonth,
  parseMonthParam,
  formatDateTime,
  formatMonthTitle,
  formatRelative,
  getDaysInMonth,
  getFirstWeekday,
  isInMonth,
  shiftMonth,
} from './date'

const ts = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m, d, h, min).getTime()

describe('date utils', () => {
  it('formats date and datetime in local time, padding hours/minutes', () => {
    expect(formatDate(ts(2026, 7, 5))).toBe('8月5日')
    expect(formatDateTime(ts(2026, 7, 5, 9, 3))).toBe('2026年8月5日 09:03')
    expect(formatMonthTitle(2026, 0)).toBe('2026年1月')
  })

  it('counts days in month, including leap February', () => {
    expect(getDaysInMonth(2024, 1)).toBe(29)
    expect(getDaysInMonth(2026, 1)).toBe(28)
    expect(getDaysInMonth(2026, 11)).toBe(31)
  })

  it('returns weekday of the 1st (0 = Sunday)', () => {
    expect(getFirstWeekday(2026, 1)).toBe(0) // 2026-02-01 是周日
    expect(getFirstWeekday(2026, 7)).toBe(6) // 2026-08-01 是周六
  })

  it('checks month membership at month boundaries', () => {
    expect(isInMonth(ts(2026, 7, 31, 23, 59), 2026, 7)).toBe(true)
    expect(isInMonth(ts(2026, 8, 1), 2026, 7)).toBe(false)
  })

  it('shifts months across year boundaries', () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 })
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 })
  })

  it('formats file date from local date (not UTC)', () => {
    // 本地凌晨：toISOString 在东八区会得到前一天，这里必须是当天
    expect(formatDateForFile(new Date(2026, 0, 2, 0, 30))).toBe('2026-01-02')
  })

  it('formats relative time, falling back to full datetime after a day', () => {
    const now = ts(2026, 7, 15, 12, 0)
    expect(formatRelative(now - 30_000, now)).toBe('刚刚')
    expect(formatRelative(now - 5 * 60_000, now)).toBe('5 分钟前')
    expect(formatRelative(now - 3 * 3600_000, now)).toBe('3 小时前')
    expect(formatRelative(ts(2026, 7, 13, 9, 5), now)).toBe('2026年8月13日 09:05')
  })

  it('formats and parses month params', () => {
    expect(formatMonthParam(2026, 7)).toBe('2026-08')
    expect(parseMonthParam('2026-08')).toEqual({ year: 2026, month: 7 })
    expect(parseMonthParam('2026-13')).toBeNull()
    expect(parseMonthParam('2026-00')).toBeNull()
    expect(parseMonthParam('2026-8')).toBeNull()
    expect(parseMonthParam(null)).toBeNull()
  })

  it('groups consecutive items by calendar month, keeping order', () => {
    const items = [ts(2026, 7, 31, 23, 59), ts(2026, 7, 1), ts(2026, 6, 15), ts(2025, 6, 15)].map((startTime) => ({
      startTime,
    }))
    const groups = groupByMonth(items)
    expect(groups.map((g) => [g.year, g.month, g.items.length])).toEqual([
      [2026, 7, 2],
      [2026, 6, 1],
      [2025, 6, 1],
    ])
    expect(groups[0].items[0]).toBe(items[0])
    expect(groupByMonth([])).toEqual([])
  })
})
