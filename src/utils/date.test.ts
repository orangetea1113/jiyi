import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDateForFile,
  formatDateTime,
  formatMonthTitle,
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
})
