import { getTypeConfig } from '../constants/activityTypes'
import type { Activity, ActivityType } from '../types'

/**
 * 记录搜索（纯本地，数据量为个人记录级别，直接线性扫描）
 *
 * 规则：
 * - 关键词按空白拆分，多个关键词需同时命中（AND），每个关键词命中任一字段即可
 * - 搜索字段：标题、地点（名称 / 地址 / 城市 / 省份）、备注、活动类型名称
 * - 不区分大小写与全角半角（NFKC 归一化），如「ＫＴＶ」能搜到「ktv」
 * - 结果按活动时间倒序，与时间线一致
 */

/** 归一化：全角转半角 + 小写 */
export const normalizeText = (s: string) => s.normalize('NFKC').toLowerCase()

/** 拆分关键词：按空白分隔，去空、去重 */
export function parseKeywords(query: string): string[] {
  return [...new Set(normalizeText(query).split(/\s+/).filter(Boolean))]
}

/** 标题之外的命中位置：卡片上额外展示一行，告诉用户为什么搜到这条 */
export interface SearchSnippet {
  field: 'location' | 'note'
  text: string
}

export interface SearchHit {
  activity: Activity
  /** 所有关键词都在标题或类型名里命中时为 null（标题高亮已足够说明） */
  snippet: SearchSnippet | null
}

/** 地点展示文本：名称 · 地址，城市 / 省份不在其中时补在后面（让命中的城市名可见） */
export function locationText(a: Activity): string {
  const parts = [a.locationName, a.address].map((s) => s.trim()).filter(Boolean)
  for (const region of [a.city, a.province]) {
    const r = region?.trim()
    if (r && !parts.some((p) => p.includes(r))) parts.push(r)
  }
  return parts.join(' · ')
}

/**
 * 逐字归一化，并记下每个归一化字符对应的原文范围。
 * NFKC 可能改变长度（「…」→「...」、「㎡」→「m2」），有了映射才能把命中位置准确对回原文。
 */
function normalizeWithMap(text: string) {
  let norm = ''
  const start: number[] = [] // 归一化第 i 个字符 → 原文起点
  const end: number[] = [] // 归一化第 i 个字符 → 原文终点（不含）
  for (let i = 0; i < text.length; ) {
    const ch = String.fromCodePoint(text.codePointAt(i)!)
    const n = normalizeText(ch)
    for (let j = 0; j < n.length; j++) {
      start.push(i)
      end.push(i + ch.length)
    }
    norm += n
    i += ch.length
  }
  return { norm, start, end }
}

/** 截取备注中关键词附近的片段，前后各保留约 radius 个字符 */
export function excerpt(text: string, keyword: string, radius = 16): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const { norm, start, end } = normalizeWithMap(flat)
  const idx = norm.indexOf(keyword)
  if (idx < 0) return flat.length > radius * 2 ? `${flat.slice(0, radius * 2)}…` : flat
  const from = start[Math.max(0, idx - radius)]
  const to = end[Math.min(norm.length, idx + keyword.length + radius) - 1]
  return `${from > 0 ? '…' : ''}${flat.slice(from, to)}${to < flat.length ? '…' : ''}`
}

/** 匹配单条记录；未命中返回 null */
export function matchActivity(a: Activity, keywords: string[]): SearchHit | null {
  if (keywords.length === 0) return null

  const title = normalizeText(a.title)
  const typeLabel = normalizeText(getTypeConfig(a.type).label)
  const location = normalizeText([a.locationName, a.address, a.city ?? '', a.province ?? ''].join('\n'))
  const note = normalizeText(a.note)

  let snippet: SearchSnippet | null = null
  for (const k of keywords) {
    if (title.includes(k) || typeLabel.includes(k)) continue
    if (location.includes(k)) {
      snippet ??= { field: 'location', text: locationText(a) }
      continue
    }
    if (note.includes(k)) {
      snippet ??= { field: 'note', text: excerpt(a.note, k) }
      continue
    }
    return null
  }
  return { activity: a, snippet }
}

/** 搜索记录：关键词为空时返回空数组；type 为可选的类型筛选 */
export function searchActivities(
  activities: readonly Activity[],
  query: string,
  type: ActivityType | null = null,
): SearchHit[] {
  const keywords = parseKeywords(query)
  if (keywords.length === 0) return []
  const hits: SearchHit[] = []
  for (const a of activities) {
    if (type && a.type !== type) continue
    const hit = matchActivity(a, keywords)
    if (hit) hits.push(hit)
  }
  return hits.sort((x, y) => y.activity.startTime - x.activity.startTime)
}

/** 高亮分段：把文本按关键词命中位置切成 [{ text, hit }]，供渲染 <mark> */
export function splitHighlight(text: string, keywords: readonly string[]): { text: string; hit: boolean }[] {
  if (keywords.length === 0 || text === '') return [{ text, hit: false }]

  const { norm, start, end } = normalizeWithMap(text)
  const marks = Array.from({ length: text.length }, () => false)
  for (const k of keywords) {
    for (let i = norm.indexOf(k); i >= 0; i = norm.indexOf(k, i + 1)) {
      marks.fill(true, start[i], end[i + k.length - 1])
    }
  }

  const parts: { text: string; hit: boolean }[] = []
  let from = 0
  for (let i = 1; i <= text.length; i++) {
    if (i === text.length || marks[i] !== marks[from]) {
      parts.push({ text: text.slice(from, i), hit: marks[from] })
      from = i
    }
  }
  return parts
}
