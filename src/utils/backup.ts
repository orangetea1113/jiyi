import { isActivityType } from '../constants/activityTypes'
import { isDemoActivity } from '../data/mockData'
import type { Activity } from '../types'
import { normalizeCost } from './cost'
import { normalizeLabels } from './labels'

/** 导入方式：合并（按 id 去重，保留较新的版本）/ 覆盖（替换全部现有记录） */
export type ImportMode = 'merge' | 'replace'

export interface ParsedBackup {
  activities: Activity[]
  /** 格式不合法而被跳过的条数（示例记录不计入，直接忽略） */
  skipped: number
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
    photos: Array.isArray(r.photos) ? r.photos.filter(isStr) : [],
    createdAt,
    updatedAt: isNum(r.updatedAt) ? r.updatedAt : createdAt,
  }
}

/**
 * 解析备份文件内容。
 * 接受「我的 → 数据导出」生成的记录数组，也兼容 `{ activities: [...] }` 包装格式。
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
  return { activities, skipped }
}

export interface MergeResult {
  activities: Activity[]
  /** 需要写入存储的记录（新增 + 被更新） */
  changed: Activity[]
  added: number
  updated: number
}

/** 按 id 合并：新 id 追加；已存在的 id 仅当导入版本更新（updatedAt 更大）时替换 */
export function mergeActivities(current: Activity[], incoming: Activity[]): MergeResult {
  const byId = new Map(incoming.map((a) => [a.id, a]))
  const updated: Activity[] = []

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
