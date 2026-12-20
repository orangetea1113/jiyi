import { CUSTOM_TYPE_ID, type ActivityTypeConfig } from '../constants/activityTypes'
import type { CustomType } from '../types'

/** 自定义类型最多个数 */
export const MAX_CUSTOM_TYPES = 20
/** 名称最长字数（类型标签在卡片、筛选栏里空间有限） */
export const MAX_TYPE_LABEL = 6

/** 可选颜色（避开内置类型的主色，深浅两种背景上都清楚） */
export const TYPE_COLORS = [
  '#e6a23c', '#00a6a6', '#2f54eb', '#eb2f96', '#13c2c2',
  '#a0522d', '#52c41a', '#fa541c', '#722ed1', '#5b8ff9',
] as const

/** 常用图标 */
export const TYPE_ICONS = [
  '🎤', '🎬', '🎨', '🎵', '🏀', '⚽', '🏸', '🧗', '🎳', '🎮',
  '🍜', '☕', '🍷', '📚', '🧘', '🏕️', '🎡', '🛍️', '🐼', '🎪',
  '✈️', '🚴', '🏊', '🎻',
] as const

/** 取文本中的第一个字符（按用户感知的字符，含组合 emoji） */
export function firstGrapheme(text: string): string {
  const s = text.trim()
  if (!s) return ''
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const [first] = new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(s)
    return first?.segment ?? ''
  }
  return Array.from(s)[0]
}

/** 规整名称：去空白、截断 */
export const normalizeTypeLabel = (label: string) =>
  Array.from(label.replace(/\s+/g, ' ').trim()).slice(0, MAX_TYPE_LABEL).join('').trim()

/** 名称校验：返回错误提示，合法时返回 null。重名比较不区分大小写与全角半角 */
export function typeLabelError(label: string, types: readonly ActivityTypeConfig[], selfId?: string): string | null {
  const name = normalizeTypeLabel(label)
  if (!name) return '请填写类型名称'
  const key = name.normalize('NFKC').toLowerCase()
  const dup = types.find((t) => t.value !== selfId && t.label.normalize('NFKC').toLowerCase() === key)
  return dup ? `已有「${dup.label}」类型` : null
}

/** 校验并规整一个自定义类型（本地存储、备份）；不合法返回 null */
export function toCustomType(raw: unknown): CustomType | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !CUSTOM_TYPE_ID.test(r.id) || typeof r.label !== 'string') return null
  const label = normalizeTypeLabel(r.label)
  if (!label) return null
  const icon = typeof r.icon === 'string' ? firstGrapheme(r.icon) : ''
  const color = typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color.toLowerCase() : TYPE_COLORS[0]
  const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : 0
  const updatedAt = typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : createdAt
  return { id: r.id as CustomType['id'], label, icon: icon || '🏷️', color, createdAt, updatedAt }
}

/** 规整一组：无效项、重复 id 丢弃，限制个数，按创建时间排序 */
export function toCustomTypes(list: unknown): CustomType[] {
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const out: CustomType[] = []
  for (const raw of list) {
    const t = toCustomType(raw)
    if (!t || seen.has(t.id)) continue
    seen.add(t.id)
    out.push(t)
  }
  return out.sort((a, b) => a.createdAt - b.createdAt).slice(0, MAX_CUSTOM_TYPES)
}
