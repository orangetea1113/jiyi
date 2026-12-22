import type { CSSProperties } from 'react'
import type { ActivityType, BuiltinActivityType, CustomType } from '../types'
import { typeInks } from '../utils/contrast'

/** 活动类型配置：标签、图标、颜色 */
export interface ActivityTypeConfig {
  value: ActivityType
  label: string
  icon: string
  color: string
  /** 浅底色：主色加 12% 透明度，深浅两种背景上都适用 */
  bg: string
  /** 用户自定义的类型（可编辑、删除） */
  custom?: boolean
}

/** 6 种内置活动类型 */
export const BUILTIN_TYPES: readonly (ActivityTypeConfig & { value: BuiltinActivityType })[] = [
  { value: 'exhibition', label: '展览', icon: '🖼️', color: '#1989fa', bg: '#1989fa1f' },
  { value: 'performance', label: '演出', icon: '🎭', color: '#ff976a', bg: '#ff976a24' },
  { value: 'escape_room', label: '密室', icon: '🔐', color: '#7232dd', bg: '#7232dd1a' },
  { value: 'script_kill', label: '剧本杀', icon: '📜', color: '#07c160', bg: '#07c1601a' },
  { value: 'sightseeing', label: '景点', icon: '🏞️', color: '#ee0a24', bg: '#ee0a241a' },
  { value: 'other', label: '其他', icon: '📌', color: '#969799', bg: '#96979924' },
]

const BUILTIN_VALUES = new Set<string>(BUILTIN_TYPES.map((t) => t.value))

/** 自定义类型 id 的格式：c- 前缀 + 字母数字与连字符 */
export const CUSTOM_TYPE_ID = /^c-[A-Za-z0-9-]{1,40}$/

/** 主色 → 浅底色（12% 透明度） */
export const typeBg = (color: string) => `${color}1f`

/**
 * 类型色作文字颜色时用：配合 className="type-ink"。
 * 主色直接当文字在浅底上不够清楚（如橙色仅 1.9:1），这里按底色算出浅色、深色模式各自达标的文字颜色，
 * 由 index.css 按当前主题取用（--type-ink）。antd Tag 可传 color="var(--type-ink)"。
 */
export function typeInkStyle(color: string, bg: string = typeBg(color)): CSSProperties {
  const { light, dark } = typeInks(color, bg)
  return { '--type-ink-light': light, '--type-ink-dark': dark } as CSSProperties
}

const toConfig = (t: CustomType): ActivityTypeConfig => ({
  value: t.id,
  label: t.label,
  icon: t.icon,
  color: t.color,
  bg: typeBg(t.color),
  custom: true,
})

/*
 * 类型注册表：内置类型 + 自定义类型（由 store/useTypeStore 在读取、修改后调用 setCustomTypes 更新）。
 * 列表顺序：内置类型（「其他」除外）→ 自定义类型（按创建顺序）→「其他」。
 */
let allTypes: readonly ActivityTypeConfig[] = BUILTIN_TYPES
let typeMap = new Map<string, ActivityTypeConfig>(allTypes.map((t) => [t.value, t]))

export function setCustomTypes(custom: readonly CustomType[]) {
  const builtin = BUILTIN_TYPES.filter((t) => t.value !== 'other')
  allTypes = [...builtin, ...custom.map(toConfig), BUILTIN_TYPES.find((t) => t.value === 'other')!]
  typeMap = new Map(allTypes.map((t) => [t.value, t]))
}

/** 当前所有类型（数组引用在类型变化前保持不变）；组件里用 hooks/useActivityTypes 以便变化时重新渲染 */
export const getActivityTypes = (): readonly ActivityTypeConfig[] => allTypes

/**
 * 运行时校验（URL 参数、备份等外部输入不可信）：内置类型，或格式正确的自定义类型 id。
 * 自定义类型不要求当前存在：导入的记录可能先于类型到达，类型被删除时记录会改归「其他」。
 */
export function isActivityType(value: unknown): value is ActivityType {
  return typeof value === 'string' && (BUILTIN_VALUES.has(value) || CUSTOM_TYPE_ID.test(value))
}

/** 获取类型配置（未知类型兜底为「其他」） */
export function getTypeConfig(type: string): ActivityTypeConfig {
  return typeMap.get(type) ?? typeMap.get('other')!
}

/** 统计、筛选用：不存在的类型归为「其他」，与显示一致 */
export const resolveType = (type: string): ActivityType => getTypeConfig(type).value

/** 主题色 */
export const PRIMARY_COLOR = '#ee0a24'
