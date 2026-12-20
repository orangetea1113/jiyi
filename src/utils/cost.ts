import { getActivityTypes, resolveType, type ActivityTypeConfig } from '../constants/activityTypes'
import type { Activity } from '../types'

/**
 * 花费：以「元」存储（最多两位小数），0 表示免费，null 表示没有填写。
 * 求和在「分」上进行，避免浮点误差（0.1 + 0.2）。
 */

/** 单条记录花费上限（元）：防止误输入的超长数字撑坏统计 */
export const MAX_COST = 9_999_999

const toCents = (yuan: number) => Math.round(yuan * 100)
const fromCents = (cents: number) => cents / 100

/** 规整外部数据（导入、草稿）：非负有限数字保留两位小数并限制上限，否则为 null */
export function normalizeCost(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null
  return fromCents(toCents(Math.min(v, MAX_COST)))
}

/**
 * 输入框过滤：只保留数字和一个小数点，小数最多两位，去掉多余的前导 0。
 * 返回值总能被 parseCostInput 解析（空串和单独的「.」表示未填写）。
 */
export function sanitizeCostInput(text: string): string {
  let s = text.replace(/[^\d.]/g, '')
  const dot = s.indexOf('.')
  if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '').slice(0, 2)
  s = s.replace(/^0+(?=\d)/, '')
  // 整数部分位数不超过上限
  const [int, frac] = s.split('.')
  const maxDigits = String(MAX_COST).length
  if (int.length > maxDigits) s = int.slice(0, maxDigits) + (frac !== undefined ? `.${frac}` : '')
  return s
}

/** 输入框文本 → 花费；空白或单独的「.」为 null */
export function parseCostInput(text: string): number | null {
  const s = text.trim()
  if (s === '' || s === '.') return null
  return normalizeCost(Number(s))
}

/** 花费 → 输入框文本（null 为空串） */
export const costToInput = (cost: number | null) => (cost === null ? '' : String(cost))

/** 展示：¥1,280 / ¥99.5 / 免费 */
export function formatCost(cost: number): string {
  if (cost === 0) return '免费'
  return `¥${cost.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`
}

/** 金额展示（总计、平均等，0 显示为 ¥0 而不是「免费」） */
export const formatAmount = (yuan: number) =>
  `¥${yuan.toLocaleString('zh-CN', { maximumFractionDigits: yuan >= 100 ? 0 : 2 })}`

export interface CostSummary {
  /** 填写了花费的记录数（含免费） */
  count: number
  /** 总花费（元） */
  total: number
  /** 平均每场（元，按填写了花费的记录计算）；没有记录时为 0 */
  average: number
  /** 花费最高的记录（并列取较新的）；没有花费大于 0 的记录时为 null */
  max: Activity | null
  /** 有花费记录的类型，按总花费从多到少（同额按内置类型顺序） */
  types: (ActivityTypeConfig & { total: number; count: number })[]
}

export function summarizeCost(list: readonly Activity[]): CostSummary {
  let count = 0
  let cents = 0
  let max: Activity | null = null
  const byType = new Map<string, { cents: number; count: number }>()

  for (const a of list) {
    if (a.cost === null) continue
    count++
    const c = toCents(a.cost)
    cents += c
    const type = resolveType(a.type)
    const t = byType.get(type) ?? { cents: 0, count: 0 }
    t.cents += c
    t.count++
    byType.set(type, t)
    if (a.cost > 0 && (!max || a.cost > max.cost! || (a.cost === max.cost && a.startTime > max.startTime))) max = a
  }

  const types = getActivityTypes().flatMap((t) => {
    const s = byType.get(t.value)
    return s ? [{ ...t, total: fromCents(s.cents), count: s.count }] : []
  }).sort((a, b) => b.total - a.total)

  return {
    count,
    total: fromCents(cents),
    average: count ? fromCents(Math.round(cents / count)) : 0,
    max,
    types,
  }
}
