import { getTypeConfig, resolveType } from '../constants/activityTypes'
import type { Activity, ActivityType } from '../types'
import { detailSearchFields } from './details'

/**
 * 记录搜索（纯本地，数据量为个人记录级别，直接线性扫描）
 *
 * 规则：
 * - 关键词按空白拆分，多个关键词需同时命中（AND），每个关键词命中任一字段即可
 * - 搜索字段：标题、地点（名称 / 地址 / 城市 / 省份）、同行人、标签、类型专属字段（卡司、艺术家、角色、DM、座位、种类）、
 *   备注、活动类型名称
 * - 不区分大小写与全角半角（NFKC 归一化），如「ＫＴＶ」能搜到「ktv」
 * - 拼音（传入 pinyin 匹配函数时）：标题、地点、同行人、标签、类型名支持全拼、首字母与混合（shanghai / shbwg / haibo），
 *   类型专属字段里的名字与种类也支持；支持多音字；命中需覆盖至少 2 个字（按词搜索，避免单个音节的大量误命中）；
 *   备注是长文本，拼音缩写容易误命中（如 gd 命中「疙瘩」），不参与拼音匹配
 * - 结果按活动时间倒序，与时间线一致
 */

/**
 * 拼音匹配函数（pinyin-match 的 match，由页面按需加载后传入）：
 * 命中返回原文中的 [起, 止]（两端都包含，JS 字符串下标），未命中返回 false
 */
export type PinyinMatcher = (text: string, keyword: string) => [number, number] | false

/**
 * 能按拼音匹配的关键词：去掉隔音符（xi'an）后为 2 个及以上字母，返回去掉隔音符的结果，否则 null。
 * 单个字母会命中大量汉字（任何声母相同的字），不做拼音匹配。
 */
export function pinyinKey(keyword: string): string | null {
  const k = keyword.replace(/['’]/g, '')
  return /^[a-z]{2,}$/.test(k) ? k : null
}

/**
 * 用拼音匹配一段原文，返回命中范围（[起, 止)），不能 / 未命中时为 null。
 * 只接受覆盖 2 个及以上字符的命中：单个音节对应的汉字太多，且拼音库按前缀匹配多音字，
 * 会出现「xian」命中「羊」（生僻读音 xiang）这类误命中；按拼音搜索的通常也是词而不是单字。
 */
function pinyinRange(pinyin: PinyinMatcher | null | undefined, text: string, keyword: string): [number, number] | null {
  const key = pinyin ? pinyinKey(keyword) : null
  if (!key || !text) return null
  const r = pinyin!(text, key)
  if (!r) return null
  const range: [number, number] = [r[0], r[1] + 1]
  return Array.from(text.slice(...range)).length >= 2 ? range : null
}

/** 归一化：全角转半角 + 小写 */
const normalizeText = (s: string) => s.normalize('NFKC').toLowerCase()

/** 拆分关键词：按空白分隔，去空、去重 */
export function parseKeywords(query: string): string[] {
  return [...new Set(normalizeText(query).split(/\s+/).filter(Boolean))]
}

/** 标题之外的命中位置：卡片上额外展示一行，告诉用户为什么搜到这条 */
export interface SearchSnippet {
  field: 'location' | 'companions' | 'tags' | 'details' | 'note'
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
export function matchActivity(a: Activity, keywords: string[], pinyin: PinyinMatcher | null = null): SearchHit | null {
  if (keywords.length === 0) return null

  const typeLabelRaw = getTypeConfig(a.type).label
  const locationFields = [a.locationName, a.address, a.city ?? '', a.province ?? '']
  const title = normalizeText(a.title)
  const typeLabel = normalizeText(typeLabelRaw)
  const location = normalizeText(locationFields.join('\n'))
  const note = normalizeText(a.note)
  const detailFields = detailSearchFields(a)
  // 地点各字段分别做拼音匹配，避免首字母缩写跨字段拼出误命中
  const py = (text: string, k: string) => pinyinRange(pinyin, text, k) !== null

  let snippet: SearchSnippet | null = null
  for (const k of keywords) {
    if (title.includes(k) || typeLabel.includes(k) || py(a.title, k) || py(typeLabelRaw, k)) continue
    if (location.includes(k) || locationFields.some((f) => py(f, k))) {
      snippet ??= { field: 'location', text: locationText(a) }
      continue
    }
    if (a.companions.some((c) => normalizeText(c).includes(k) || py(c, k))) {
      snippet ??= { field: 'companions', text: a.companions.join('、') }
      continue
    }
    if (a.tags.some((t) => normalizeText(t).includes(k) || py(t, k))) {
      snippet ??= { field: 'tags', text: a.tags.map((t) => `#${t}`).join(' ') }
      continue
    }
    const detail = detailFields.find((f) => f.values.some((v) => normalizeText(v).includes(k) || (f.pinyin && py(v, k))))
    if (detail) {
      snippet ??= { field: 'details', text: `${detail.label}：${detail.values.join('、')}` }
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
  pinyin: PinyinMatcher | null = null,
): SearchHit[] {
  const keywords = parseKeywords(query)
  if (keywords.length === 0) return []
  const hits: SearchHit[] = []
  for (const a of activities) {
    if (type && resolveType(a.type) !== type) continue
    const hit = matchActivity(a, keywords, pinyin)
    if (hit) hits.push(hit)
  }
  return hits.sort((x, y) => y.activity.startTime - x.activity.startTime)
}

/**
 * 高亮分段：把文本按关键词命中位置切成 [{ text, hit }]，供渲染 <mark>。
 * 传入 pinyin 时，拼音命中的汉字也会高亮（备注片段不传，与匹配规则一致）。
 */
export function splitHighlight(
  text: string,
  keywords: readonly string[],
  pinyin: PinyinMatcher | null = null,
): { text: string; hit: boolean }[] {
  if (keywords.length === 0 || text === '') return [{ text, hit: false }]

  const { norm, start, end } = normalizeWithMap(text)
  const marks = Array.from({ length: text.length }, () => false)
  for (const k of keywords) {
    for (let i = norm.indexOf(k); i >= 0; i = norm.indexOf(k, i + 1)) {
      marks.fill(true, start[i], end[i + k.length - 1])
    }
    const r = pinyinRange(pinyin, text, k)
    if (r) marks.fill(true, r[0], r[1])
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
