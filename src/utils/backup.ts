import { isActivityType } from '../constants/activityTypes'
import { isDemoActivity } from '../data/mockData'
import type { Activity, CustomType, Wish } from '../types'
import { toCustomTypes } from './customTypes'
import { normalizeCost } from './cost'
import { normalizeLabels } from './labels'
import { normalizeDeadline } from './wish'
import { normalizeDetails } from './details'

/** 导入方式：合并（按 id 去重，保留较新的版本）/ 覆盖（替换全部现有记录） */
export type ImportMode = 'merge' | 'replace'

export interface ParsedBackup {
  activities: Activity[]
  /** 格式不合法而被跳过的条数（示例记录不计入，直接忽略） */
  skipped: number
  /** 想去清单；备份里没有这一项（旧版导出、或导出时清单为空）时为 null，导入时不改动现有清单 */
  wishes: Wish[] | null
  /** 自定义类型；备份里没有这一项时为 null，导入时不改动现有类型 */
  types: CustomType[] | null
}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const strOr = (v: unknown, fallback = '') => (isStr(v) ? v : fallback)
const numOrNull = (v: unknown) => (isNum(v) ? v : null)
const strOrNull = (v: unknown) => (isStr(v) && v ? v : null)

/**
 * 校验并规整单条记录：id / title / type / startTime 必须合法，
 * 其余字段缺失或类型不对时回落为默认值（兼容旧版本导出的数据）。
 */
export function toActivity(raw: unknown): Activity | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>

  if (!isStr(r.id) || !r.id || !isStr(r.title) || !isActivityType(r.type) || !isNum(r.startTime)) {
    return null
  }

  const latitude = numOrNull(r.latitude)
  const longitude = numOrNull(r.longitude)
  const hasCoord = latitude !== null && longitude !== null
  const rating = isNum(r.rating) ? Math.min(5, Math.max(0, Math.round(r.rating))) : 0
  const createdAt = isNum(r.createdAt) ? r.createdAt : r.startTime

  return {
    id: r.id,
    title: r.title,
    type: r.type,
    startTime: r.startTime,
    locationName: strOr(r.locationName),
    address: strOr(r.address),
    // 经纬度必须成对出现，否则地图聚合会出错
    latitude: hasCoord ? latitude : null,
    longitude: hasCoord ? longitude : null,
    province: strOrNull(r.province),
    city: strOrNull(r.city),
    rating,
    cost: normalizeCost(r.cost),
    companions: normalizeLabels(r.companions, 'companions'),
    tags: normalizeLabels(r.tags, 'tags'),
    note: strOr(r.note),
    // 只保留与类型对应的一组；类型不存在（如自定义类型）时为空
    details: normalizeDetails(r.details, r.type),
    photos: Array.isArray(r.photos) ? r.photos.filter(isStr) : [],
    createdAt,
    updatedAt: isNum(r.updatedAt) ? r.updatedAt : createdAt,
  }
}

/** 校验并规整想去清单中的一项：id / title / type 必须合法 */
export function toWish(raw: unknown): Wish | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  if (!isStr(r.id) || !r.id || !isStr(r.title) || !isActivityType(r.type)) return null

  const latitude = numOrNull(r.latitude)
  const longitude = numOrNull(r.longitude)
  const hasCoord = latitude !== null && longitude !== null
  const createdAt = isNum(r.createdAt) ? r.createdAt : 0
  return {
    id: r.id,
    title: r.title,
    type: r.type,
    locationName: strOr(r.locationName),
    address: strOr(r.address),
    latitude: hasCoord ? latitude : null,
    longitude: hasCoord ? longitude : null,
    province: strOrNull(r.province),
    city: strOrNull(r.city),
    note: strOr(r.note),
    deadline: normalizeDeadline(r.deadline),
    createdAt,
    updatedAt: isNum(r.updatedAt) ? r.updatedAt : createdAt,
  }
}

/** 规整一组想去清单（备份、本地存储）：无效项与重复 id 丢弃 */
export function toWishes(list: unknown): Wish[] {
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const out: Wish[] = []
  for (const raw of list) {
    const w = toWish(raw)
    if (!w || seen.has(w.id)) continue
    seen.add(w.id)
    out.push(w)
  }
  return out
}

/**
 * 解析备份文件内容。
 * 接受「我的 → 数据导出」生成的记录数组，或 `{ activities, wishes?, types? }` 包装格式（有想去清单或自定义类型时导出为后者）。
 * 文件整体格式不对时抛出带中文说明的错误。
 */
export function parseBackup(text: string): ParsedBackup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('文件不是有效的 JSON')
  }

  const list =
    Array.isArray(data)
      ? data
      : (data as { activities?: unknown } | null)?.activities

  if (!Array.isArray(list)) throw new Error('文件格式不正确，请选择「迹忆」导出的备份文件')

  const activities: Activity[] = []
  const seen = new Set<string>()
  let skipped = 0
  for (const raw of list) {
    // 旧版导出可能带有示例记录：忽略，避免清除后又被导入回来
    if (typeof raw === 'object' && raw !== null && isDemoActivity(raw)) continue
    const a = toActivity(raw)
    // 文件内重复 id 只保留第一条
    if (!a || seen.has(a.id)) {
      skipped++
      continue
    }
    seen.add(a.id)
    activities.push(a)
  }
  const wrapper = Array.isArray(data) ? {} : (data as { wishes?: unknown; types?: unknown })
  return {
    activities,
    skipped,
    wishes: Array.isArray(wrapper.wishes) ? toWishes(wrapper.wishes) : null,
    types: Array.isArray(wrapper.types) ? toCustomTypes(wrapper.types) : null,
  }
}

export interface MergeResult<T = Activity> {
  activities: T[]
  /** 需要写入存储的记录（新增 + 被更新） */
  changed: T[]
  added: number
  updated: number
}

/** 按 id 合并：新 id 追加；已存在的 id 仅当导入版本更新（updatedAt 更大）时替换（记录与想去清单共用） */
export function mergeActivities<T extends { id: string; updatedAt: number }>(
  current: readonly T[],
  incoming: readonly T[],
): MergeResult<T> {
  const byId = new Map(incoming.map((a) => [a.id, a]))
  const updated: T[] = []

  const merged = current.map((a) => {
    const next = byId.get(a.id)
    if (!next) return a
    byId.delete(a.id)
    if (next.updatedAt > a.updatedAt) {
      updated.push(next)
      return next
    }
    return a
  })

  const added = [...byId.values()]
  return {
    activities: [...added, ...merged],
    changed: [...added, ...updated],
    added: added.length,
    updated: updated.length,
  }
}
