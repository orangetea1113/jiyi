import type { ActivityFormData, Wish, WishFormData } from '../types'
import { formatDateForFile } from './date'

/** 想去清单表单的初始值 */
export function emptyWishForm(): WishFormData {
  return {
    title: '',
    type: 'other',
    locationName: '',
    address: '',
    latitude: null,
    longitude: null,
    province: null,
    city: null,
    note: '',
    deadline: null,
  }
}

/** 已有项 → 表单数据 */
export function wishToForm(w: Wish): WishFormData {
  const { id: _id, createdAt: _c, updatedAt: _u, ...data } = w
  return data
}

/**
 * 「去过了」：以想去清单中的一项为模板新建记录。
 * 沿用名称、类型与地点；截止日期不带入；时间取当前，备注是计划时写的（开放时间、票价等），不带入「我的感受」。
 */
export function wishToActivityForm(w: Wish, now = Date.now()): ActivityFormData {
  const startTime = new Date(now)
  startTime.setSeconds(0, 0)
  return {
    title: w.title,
    type: w.type,
    startTime: startTime.getTime(),
    locationName: w.locationName,
    address: w.address,
    latitude: w.latitude,
    longitude: w.longitude,
    province: w.province,
    city: w.city,
    rating: 0,
    cost: null,
    companions: [],
    tags: [],
    note: '',
    details: {},
    photos: [],
  }
}

// ---------------- 截止日期 ----------------
/*
 * 截止日期是「哪一天」而不是某个时刻，存为本地日期字符串「2027-01-05」：
 * 换时区、换设备导入时日期不变，也不用处理时分秒。当天仍算没结束。
 */

/** 剩余天数在这之内（含）算「快截止」：标红、排在前面 */
export const DEADLINE_SOON_DAYS = 7

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** 「2027-01-05」→ 本地日期；格式不对或日期不存在（如 2 月 30 日）返回 null */
export function parseDeadline(value: string): Date | null {
  const m = DATE_KEY.exec(value)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return formatDateForFile(d) === value ? d : null
}

/** 外部输入（备份、本地存储）→ 合法的截止日期或 null */
export const normalizeDeadline = (v: unknown): string | null =>
  typeof v === 'string' && parseDeadline(v) ? v : null

/** 日期 → 截止日期字符串 */
export const toDeadline = (d: Date): string => formatDateForFile(d)

/** 距截止还有几天：今天截止为 0，已过为负数（按自然日算，不受时分秒影响） */
export function daysUntilDeadline(deadline: string, now = new Date()): number {
  const d = parseDeadline(deadline)
  if (!d) return Infinity
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  // 用 UTC 日期差，避开夏令时那天只有 23 小时的问题
  const utc = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
  return Math.round((utc(d) - utc(today)) / 86_400_000)
}

export type DeadlineState =
  | { kind: 'none' }
  | { kind: 'later' | 'soon'; days: number }
  | { kind: 'today' }
  | { kind: 'ended'; days: number }

export function deadlineState(w: Pick<Wish, 'deadline'>, now = new Date()): DeadlineState {
  if (!w.deadline) return { kind: 'none' }
  const days = daysUntilDeadline(w.deadline, now)
  if (!Number.isFinite(days)) return { kind: 'none' }
  if (days < 0) return { kind: 'ended', days: -days }
  if (days === 0) return { kind: 'today' }
  return { kind: days <= DEADLINE_SOON_DAYS ? 'soon' : 'later', days }
}

/** 截止日期「1月5日」（不是今年时带年份） */
export function formatDeadline(deadline: string, now = new Date()): string {
  const d = parseDeadline(deadline)
  if (!d) return ''
  const md = `${d.getMonth() + 1}月${d.getDate()}日`
  return d.getFullYear() === now.getFullYear() ? md : `${d.getFullYear()}年${md}`
}

/** 卡片上的截止提示 */
export function deadlineText(w: Pick<Wish, 'deadline'>, now = new Date()): string {
  const state = deadlineState(w, now)
  if (state.kind === 'none' || !w.deadline) return ''
  const date = formatDeadline(w.deadline, now)
  switch (state.kind) {
    case 'today':
      return '今天截止'
    case 'soon':
      return `还剩 ${state.days} 天 · ${date}截止`
    case 'later':
      return `${date}截止`
    case 'ended':
      return `已于 ${date}截止`
  }
}

/** 7 天内（含今天）截止、还没结束的项数 */
export const countDueSoon = (wishes: readonly Wish[], now = new Date()) =>
  wishes.filter((w) => {
    const k = deadlineState(w, now).kind
    return k === 'soon' || k === 'today'
  }).length

/**
 * 清单排序：
 * 1. 有截止日期且没结束的，截止早的在前（快结束了先看到）
 * 2. 没有截止日期的，新加入的在前
 * 3. 已结束的放最后，最近结束的在前
 */
export function sortWishes(wishes: readonly Wish[], now = new Date()): Wish[] {
  const rank = (w: Wish) => {
    const s = deadlineState(w, now)
    if (s.kind === 'none') return { group: 1, key: -w.createdAt }
    if (s.kind === 'ended') return { group: 2, key: s.days }
    return { group: 0, key: s.kind === 'today' ? 0 : s.days }
  }
  return wishes
    .map((w) => ({ w, r: rank(w) }))
    .sort((a, b) => a.r.group - b.r.group || a.r.key - b.r.key || b.w.createdAt - a.w.createdAt)
    .map((x) => x.w)
}
