import type {
  Activity,
  ActivityDetails,
  EscapeRoomDetails,
  ExhibitionDetails,
  PerformanceDetails,
  PerformanceGenre,
  ScareLevel,
  ScriptGenre,
  ScriptKillDetails,
} from '../types'
import { normalizeLabels, type LabelField } from './labels'

/**
 * 类型专属字段：演出、密室、剧本杀、展览各有一组，全部选填；景点、「其他」与自定义类型没有。
 *
 * 存储：记录的 details 只保留与其类型对应的一组，全空时不保存（normalizeDetails）。
 * 表单编辑时各类型的内容都留在内存里，切换类型再切回来不会丢，保存时再按当前类型取。
 */

export type DetailType = keyof ActivityDetails

export const isDetailType = (type: string): type is DetailType =>
  type === 'performance' || type === 'escape_room' || type === 'script_kill' || type === 'exhibition'

export interface Choice<T> {
  value: T
  label: string
}

export const PERFORMANCE_GENRES: readonly Choice<PerformanceGenre>[] = [
  { value: 'drama', label: '话剧' },
  { value: 'musical', label: '音乐剧' },
  { value: 'concert', label: '演唱会' },
  { value: 'festival', label: '音乐节' },
  { value: 'standup', label: '脱口秀' },
  { value: 'dance', label: '舞剧' },
  { value: 'opera', label: '戏曲' },
  { value: 'other', label: '其他' },
]

export const SCARE_LEVELS: readonly Choice<ScareLevel>[] = [
  { value: 'none', label: '无恐' },
  { value: 'mild', label: '微恐' },
  { value: 'medium', label: '中恐' },
  { value: 'heavy', label: '重恐' },
]

export const SCRIPT_GENRES: readonly Choice<ScriptGenre>[] = [
  { value: 'mystery', label: '推理' },
  { value: 'emotional', label: '情感' },
  { value: 'fun', label: '欢乐' },
  { value: 'mechanic', label: '机制' },
  { value: 'horror', label: '恐怖' },
  { value: 'faction', label: '阵营' },
]

export const ESCAPE_RESULTS: readonly Choice<boolean>[] = [
  { value: true, label: '通关' },
  { value: false, label: '未通关' },
]

/** 剧本杀结果：凶手看有没有藏住，平民看有没有盘对 */
export const scriptResults = (murderer: boolean): readonly Choice<boolean>[] =>
  murderer
    ? [
        { value: true, label: '藏住了' },
        { value: false, label: '被找出' },
      ]
    : [
        { value: true, label: '盘对了' },
        { value: false, label: '没盘对' },
      ]

export const SEAT_MAX_LENGTH = 30
export const NAME_MAX_LENGTH = 20
export const MAX_MINUTES = 999
export const MAX_HOURS = 24

const labelOf = <T>(list: readonly Choice<T>[], value: T | null) => list.find((c) => c.value === value)?.label ?? ''

// ---------------- 空值与规整 ----------------

export const emptyPerformance = (): PerformanceDetails => ({ genre: null, cast: [], seat: '' })
export const emptyEscapeRoom = (): EscapeRoomDetails => ({ cleared: null, minutes: null, scare: null })
export const emptyScriptKill = (): ScriptKillDetails => ({
  genre: null,
  role: '',
  murderer: false,
  won: null,
  hours: null,
  dm: '',
})
export const emptyExhibition = (): ExhibitionDetails => ({ artists: [] })

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const oneOf = <T>(list: readonly Choice<T>[], v: unknown): T | null =>
  list.some((c) => c.value === v) ? (v as T) : null
const boolOrNull = (v: unknown) => (typeof v === 'boolean' ? v : null)
const text = (v: unknown, max: number) =>
  typeof v === 'string' ? Array.from(v.replace(/\s+/g, ' ').trim()).slice(0, max).join('') : ''

/** 用时：1–999 的整数分钟 */
export function normalizeMinutes(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null
  const n = Math.round(v)
  return n >= 1 && n <= MAX_MINUTES ? n : null
}

/** 时长：大于 0、不超过 24 小时，保留一位小数 */
export function normalizeHours(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null
  const n = Math.round(v * 10) / 10
  return n > 0 && n <= MAX_HOURS ? n : null
}

function normalizePerformance(r: Record<string, unknown>): PerformanceDetails | null {
  const d: PerformanceDetails = {
    genre: oneOf(PERFORMANCE_GENRES, r.genre),
    cast: normalizeLabels(r.cast, 'cast'),
    seat: text(r.seat, SEAT_MAX_LENGTH),
  }
  return d.genre || d.cast.length || d.seat ? d : null
}

function normalizeEscapeRoom(r: Record<string, unknown>): EscapeRoomDetails | null {
  const d: EscapeRoomDetails = {
    cleared: boolOrNull(r.cleared),
    minutes: normalizeMinutes(r.minutes),
    scare: oneOf(SCARE_LEVELS, r.scare),
  }
  return d.cleared !== null || d.minutes !== null || d.scare ? d : null
}

function normalizeScriptKill(r: Record<string, unknown>): ScriptKillDetails | null {
  const d: ScriptKillDetails = {
    genre: oneOf(SCRIPT_GENRES, r.genre),
    role: text(r.role, NAME_MAX_LENGTH),
    murderer: r.murderer === true,
    won: boolOrNull(r.won),
    hours: normalizeHours(r.hours),
    dm: text(r.dm, NAME_MAX_LENGTH),
  }
  return d.genre || d.role || d.murderer || d.won !== null || d.hours !== null || d.dm ? d : null
}

function normalizeExhibition(r: Record<string, unknown>): ExhibitionDetails | null {
  const artists = normalizeLabels(r.artists, 'artists')
  return artists.length ? { artists } : null
}

/**
 * 外部输入（备份、草稿）或表单内容 → 记录上保存的 details：
 * 只取与 type 对应的一组并逐项校验、去空白；没有专属字段的类型、或全空时为 {}。
 */
export function normalizeDetails(raw: unknown, type: string): ActivityDetails {
  if (!isObj(raw) || !isDetailType(type)) return {}
  const r = raw[type]
  if (!isObj(r)) return {}
  switch (type) {
    case 'performance': {
      const d = normalizePerformance(r)
      return d ? { performance: d } : {}
    }
    case 'escape_room': {
      const d = normalizeEscapeRoom(r)
      return d ? { escape_room: d } : {}
    }
    case 'script_kill': {
      const d = normalizeScriptKill(r)
      return d ? { script_kill: d } : {}
    }
    case 'exhibition': {
      const d = normalizeExhibition(r)
      return d ? { exhibition: d } : {}
    }
  }
}

/** 「再记一次」沿用的：描述活动本身的（演出种类、剧本类型、恐怖程度、艺术家），不含本次的结果、座位、卡司 */
export function repeatDetails(source: Activity): ActivityDetails {
  const d = source.details
  const out: ActivityDetails = {}
  if (d.performance?.genre) out.performance = { ...emptyPerformance(), genre: d.performance.genre }
  if (d.escape_room?.scare) out.escape_room = { ...emptyEscapeRoom(), scare: d.escape_room.scare }
  if (d.script_kill?.genre) out.script_kill = { ...emptyScriptKill(), genre: d.script_kill.genre }
  if (d.exhibition?.artists.length) out.exhibition = { artists: [...d.exhibition.artists] }
  return out
}

// ---------------- 展示 ----------------

/** 输入框：用时只留数字（最多 3 位） */
export const sanitizeMinutesInput = (s: string) => s.replace(/\D/g, '').slice(0, 3)

/** 输入框：时长允许一位小数（如「3.5」） */
export function sanitizeHoursInput(s: string): string {
  const m = /^(\d{0,2})(\.\d?)?/.exec(s.replace(/[^\d.]/g, ''))
  return m ? m[0] : ''
}

export const parseNumberInput = (s: string): number | null => (s.trim() && Number.isFinite(Number(s)) ? Number(s) : null)

const formatHours = (h: number) => `${h} 小时`

export const escapeResultText = (d: EscapeRoomDetails) =>
  [labelOf(ESCAPE_RESULTS, d.cleared), d.minutes !== null ? `${d.minutes} 分钟` : ''].filter(Boolean).join(' · ')

export const scriptResultText = (d: ScriptKillDetails) => labelOf(scriptResults(d.murderer), d.won)

/** 详情页的一行：文字，或一组可点击的名字（跳到相关记录列表） */
export interface DetailRow {
  icon: string
  label: string
  text?: string
  names?: { field: Extract<LabelField, 'cast' | 'artists'>; list: string[] }
}

export function detailRows(a: Activity): DetailRow[] {
  const rows: DetailRow[] = []
  const { performance: p, escape_room: e, script_kill: s, exhibition: x } = a.details
  if (p) {
    if (p.genre) rows.push({ icon: '🎫', label: '演出种类', text: labelOf(PERFORMANCE_GENRES, p.genre) })
    if (p.cast.length) rows.push({ icon: '🌟', label: '卡司', names: { field: 'cast', list: p.cast } })
    if (p.seat) rows.push({ icon: '💺', label: '座位', text: p.seat })
  }
  if (e) {
    const result = escapeResultText(e)
    if (result) rows.push({ icon: e.cleared === false ? '🔒' : '🔓', label: '结果', text: result })
    if (e.scare) rows.push({ icon: '😱', label: '恐怖程度', text: labelOf(SCARE_LEVELS, e.scare) })
  }
  if (s) {
    if (s.genre) rows.push({ icon: '🧩', label: '本子类型', text: `${labelOf(SCRIPT_GENRES, s.genre)}本` })
    if (s.role || s.murderer) {
      rows.push({ icon: '🎭', label: '我的角色', text: [s.role, s.murderer ? '凶手' : ''].filter(Boolean).join(' · ') })
    }
    if (s.won !== null) rows.push({ icon: s.won ? '🏆' : '💀', label: '结果', text: scriptResultText(s) })
    if (s.hours !== null) rows.push({ icon: '⏱️', label: '时长', text: formatHours(s.hours) })
    if (s.dm) rows.push({ icon: '🎙️', label: 'DM', text: s.dm })
  }
  if (x?.artists.length) rows.push({ icon: '🎨', label: '艺术家 / 主题', names: { field: 'artists', list: x.artists } })
  return rows
}

/** 卡片上的一行摘要，如「音乐剧 · 一楼 5 排」「通关 · 58 分钟 · 中恐」；没有时为空串 */
export function detailSummary(a: Activity): string {
  const { performance: p, escape_room: e, script_kill: s, exhibition: x } = a.details
  const parts: string[] = []
  if (p) parts.push(labelOf(PERFORMANCE_GENRES, p.genre), p.cast.slice(0, 2).join('、'), p.seat)
  if (e) parts.push(escapeResultText(e), labelOf(SCARE_LEVELS, e.scare))
  if (s) {
    parts.push(s.genre ? `${labelOf(SCRIPT_GENRES, s.genre)}本` : '', s.role, s.murderer ? '凶手' : '', scriptResultText(s))
  }
  if (x) parts.push(x.artists.slice(0, 3).join('、'))
  return parts.filter(Boolean).join(' · ')
}

/** 分享图上的几行（不含已经在别处显示的内容） */
export function posterDetailLines(a: Activity): string[] {
  const { performance: p, escape_room: e, script_kill: s, exhibition: x } = a.details
  const lines: string[] = []
  if (p?.cast.length) lines.push(`🌟  ${p.cast.join('、')}`)
  if (p?.seat) lines.push(`💺  ${p.seat}`)
  if (e) {
    const t = [escapeResultText(e), labelOf(SCARE_LEVELS, e.scare)].filter(Boolean).join(' · ')
    if (t) lines.push(`${e.cleared === false ? '🔒' : '🔓'}  ${t}`)
  }
  if (s) {
    const t = [s.role, s.murderer ? '凶手' : '', scriptResultText(s)].filter(Boolean).join(' · ')
    if (t) lines.push(`🎭  ${t}`)
  }
  if (x?.artists.length) lines.push(`🎨  ${x.artists.join('、')}`)
  return lines
}

/** 搜索用的文本：名字类（卡司、艺术家、角色、DM）支持拼音，座位与种类名称只按文字匹配 */
export function detailSearchFields(a: Activity): { label: string; values: string[]; pinyin: boolean }[] {
  const { performance: p, script_kill: s, exhibition: x } = a.details
  const fields: { label: string; values: string[]; pinyin: boolean }[] = []
  if (p) {
    if (p.cast.length) fields.push({ label: '卡司', values: p.cast, pinyin: true })
    if (p.genre) fields.push({ label: '演出种类', values: [labelOf(PERFORMANCE_GENRES, p.genre)], pinyin: true })
    if (p.seat) fields.push({ label: '座位', values: [p.seat], pinyin: false })
  }
  if (s) {
    if (s.role) fields.push({ label: '角色', values: [s.role], pinyin: true })
    if (s.dm) fields.push({ label: 'DM', values: [s.dm], pinyin: true })
    if (s.genre) fields.push({ label: '本子类型', values: [`${labelOf(SCRIPT_GENRES, s.genre)}本`], pinyin: true })
  }
  if (x?.artists.length) fields.push({ label: '艺术家', values: x.artists, pinyin: true })
  return fields
}

// ---------------- 导出表格 ----------------

export const DETAIL_CSV_HEADER = [
  '演出种类', '卡司', '座位',
  '密室结果', '密室用时（分钟）', '恐怖程度',
  '剧本类型', '我的角色', '是否凶手', '剧本杀结果', '剧本杀时长（小时）', 'DM',
  '艺术家 / 主题',
] as const

export function detailCsvCells(a: Activity): (string | number | null)[] {
  const { performance: p, escape_room: e, script_kill: s, exhibition: x } = a.details
  return [
    labelOf(PERFORMANCE_GENRES, p?.genre ?? null),
    p?.cast.join('、') ?? '',
    p?.seat ?? '',
    labelOf(ESCAPE_RESULTS, e?.cleared ?? null),
    e?.minutes ?? null,
    labelOf(SCARE_LEVELS, e?.scare ?? null),
    labelOf(SCRIPT_GENRES, s?.genre ?? null),
    s?.role ?? '',
    s ? (s.murderer ? '是' : '否') : '',
    s ? scriptResultText(s) : '',
    s?.hours ?? null,
    s?.dm ?? '',
    x?.artists.join('、') ?? '',
  ]
}
