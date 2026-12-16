/** 日期工具：所有函数均按本地时区计算，month 统一为 0-indexed */

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 格式化为「8月15日」 */
export function formatDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

/** 格式化为「2026年8月15日 14:00」 */
export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** 相对时间「刚刚 / 5 分钟前 / 3 小时前」，超过一天显示完整日期时间 */
export function formatRelative(ts: number, now = Date.now()): string {
  const minutes = Math.floor((now - ts) / 60_000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小时前`
  return formatDateTime(ts)
}

/** 月份标题「2026年8月」 */
export function formatMonthTitle(year: number, month: number): string {
  return `${year}年${month + 1}月`
}

/** 某年某月的天数 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

/** 某月 1 号是星期几（0=周日） */
export function getFirstWeekday(year: number, month: number): number {
  return new Date(year, month, 1).getDay()
}

/** 时间戳是否落在指定年月 */
export function isInMonth(ts: number, year: number, month: number): boolean {
  const d = new Date(ts)
  return d.getFullYear() === year && d.getMonth() === month
}

/** 相邻月份（delta = ±1） */
export function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(year, month + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() }
}

/** 文件名友好的本地日期「2026-08-15」（toISOString 是 UTC，凌晨导出会差一天） */
export function formatDateForFile(d = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}
