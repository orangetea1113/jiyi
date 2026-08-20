import type { ActivityType } from '../types'

/** 活动类型配置：标签、图标、颜色 */
export interface ActivityTypeConfig {
  value: ActivityType
  label: string
  icon: string
  color: string
  bg: string
}

/** 6 种内置活动类型 */
export const ACTIVITY_TYPES: ActivityTypeConfig[] = [
  { value: 'exhibition', label: '展览', icon: '🖼️', color: '#1989fa', bg: '#e6f4ff' },
  { value: 'performance', label: '演出', icon: '🎭', color: '#ff976a', bg: '#fff3e8' },
  { value: 'escape_room', label: '密室', icon: '🔐', color: '#7232dd', bg: '#f3edff' },
  { value: 'script_kill', label: '剧本杀', icon: '📜', color: '#07c160', bg: '#e8f7ee' },
  { value: 'sightseeing', label: '景点', icon: '🏞️', color: '#ee0a24', bg: '#ffeaee' },
  { value: 'other', label: '其他', icon: '📌', color: '#969799', bg: '#f2f3f5' },
]

/** 按 value 快速查配置 */
export const TYPE_MAP: Record<ActivityType, ActivityTypeConfig> = ACTIVITY_TYPES.reduce(
  (acc, t) => {
    acc[t.value] = t
    return acc
  },
  {} as Record<ActivityType, ActivityTypeConfig>,
)

/** 获取类型配置（兜底 other） */
export function getTypeConfig(type: ActivityType): ActivityTypeConfig {
  return TYPE_MAP[type] ?? TYPE_MAP.other
}

/** 格式化日期为"8月15日" */
export function formatDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

/** 格式化日期时间为"2026年8月15日 14:00" */
export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${h}:${m}`
}

/** 获取月份的中文标题"2026年8月" */
export function formatMonthTitle(year: number, month: number): string {
  return `${year}年${month + 1}月`
}

/** 获取某年某月的天数 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

/** 获取某天是星期几（0=周日, 1=周一...） */
export function getDayOfWeek(year: number, month: number, date: number): number {
  return new Date(year, month, date).getDay()
}

/** 生成 UUID */
export function uuid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
