import type { Activity } from '../types'
import { formatDateForFile } from './date'

/**
 * 那年今日：往年同月同日的记录（按本地时区）。
 *
 * - 只看往年，今年的记录不算
 * - 平年的 2 月 28 日同时带上闰年 2 月 29 日的记录，否则它们要等四年才出现
 * - 按「几年前」分组，近的在前；组内按时间先后
 */
export interface OnThisDayGroup {
  /** 几年前（≥ 1） */
  yearsAgo: number
  year: number
  items: Activity[]
}

const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

export function findOnThisDay(activities: readonly Activity[], now = new Date()): OnThisDayGroup[] {
  const year = now.getFullYear()
  const month = now.getMonth()
  const day = now.getDate()
  const includeLeapDay = month === 1 && day === 28 && !isLeapYear(year)

  const byYear = new Map<number, Activity[]>()
  for (const a of activities) {
    const d = new Date(a.startTime)
    const y = d.getFullYear()
    if (y >= year || d.getMonth() !== month) continue
    const dd = d.getDate()
    if (dd !== day && !(includeLeapDay && dd === 29)) continue
    const list = byYear.get(y)
    if (list) list.push(a)
    else byYear.set(y, [a])
  }

  return [...byYear.entries()]
    .sort(([a], [b]) => b - a)
    .map(([y, items]) => ({
      yearsAgo: year - y,
      year: y,
      items: items.sort((a, b) => a.startTime - b.startTime),
    }))
}

/*
 * 「今天不再显示」：只记今天的日期，第二天自动恢复。
 * 存在本机 localStorage；读写失败（隐私模式等）时视为没有隐藏，只在本次打开期间生效。
 */
const HIDDEN_KEY = 'ji-yi-on-this-day-hidden'

export function isOnThisDayHidden(now = new Date()): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) === formatDateForFile(now)
  } catch {
    return false
  }
}

export function hideOnThisDayToday(now = new Date()) {
  try {
    localStorage.setItem(HIDDEN_KEY, formatDateForFile(now))
  } catch {
    // 写不进去也不影响：调用方已在内存中隐藏
  }
}
