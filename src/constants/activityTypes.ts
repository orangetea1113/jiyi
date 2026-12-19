import type { ActivityType } from '../types'

/** 活动类型配置：标签、图标、颜色 */
export interface ActivityTypeConfig {
  value: ActivityType
  label: string
  icon: string
  color: string
  /** 浅底色：主色加 12% 透明度，深浅两种背景上都适用 */
  bg: string
}

/** 6 种内置活动类型 */
export const ACTIVITY_TYPES: readonly ActivityTypeConfig[] = [
  { value: 'exhibition', label: '展览', icon: '🖼️', color: '#1989fa', bg: '#1989fa1f' },
  { value: 'performance', label: '演出', icon: '🎭', color: '#ff976a', bg: '#ff976a24' },
  { value: 'escape_room', label: '密室', icon: '🔐', color: '#7232dd', bg: '#7232dd1a' },
  { value: 'script_kill', label: '剧本杀', icon: '📜', color: '#07c160', bg: '#07c1601a' },
  { value: 'sightseeing', label: '景点', icon: '🏞️', color: '#ee0a24', bg: '#ee0a241a' },
  { value: 'other', label: '其他', icon: '📌', color: '#969799', bg: '#96979924' },
]

const TYPE_MAP = new Map<string, ActivityTypeConfig>(ACTIVITY_TYPES.map((t) => [t.value, t]))

/** 运行时校验（URL 参数等外部输入不可信） */
export function isActivityType(value: unknown): value is ActivityType {
  return typeof value === 'string' && TYPE_MAP.has(value)
}

/** 获取类型配置（未知类型兜底为「其他」） */
export function getTypeConfig(type: string): ActivityTypeConfig {
  return TYPE_MAP.get(type) ?? TYPE_MAP.get('other')!
}

/** 主题色 */
export const PRIMARY_COLOR = '#ee0a24'
