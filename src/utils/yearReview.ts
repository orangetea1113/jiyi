import { getActivityTypes, resolveType, type ActivityTypeConfig } from '../constants/activityTypes'
import { coordKey } from './location'
import { countByProvince, countCities } from './footprint'
import { summarizeCost, type CostSummary } from './cost'
import { countLabels } from './labels'
import type { Activity } from '../types'

/**
 * 年度回顾统计（纯函数，按本地时区划分年份与月份）
 */

/** 有记录的年份，从新到旧 */
export function availableYears(activities: readonly Activity[]): number[] {
  return [...new Set(activities.map((a) => new Date(a.startTime).getFullYear()))].sort((a, b) => b - a)
}

/**
 * 默认展示的年份：今年有记录就看今年，否则看最近一个有记录的过去年份；
 * 都没有（只有未来的记录或没有记录）时返回今年，由页面展示空状态。
 */
export function defaultReviewYear(activities: readonly Activity[], now = new Date()): number {
  const thisYear = now.getFullYear()
  const years = availableYears(activities)
  return years.find((y) => y <= thisYear) ?? thisYear
}

export interface PlaceStat {
  name: string
  count: number
  /** 有坐标时为归一化坐标，可跳转地点列表 */
  coord: string | null
}

export interface YearReview {
  year: number
  total: number
  cities: number
  provinces: number
  places: number
  /** 1-12 月每月场数（下标 0 = 1 月） */
  monthly: number[]
  /** 场数最多的月份（0-indexed，可能并列）；全年无记录时为空 */
  busiestMonths: number[]
  /** 最忙月份的场数（并列时为每个月各自的场数）；全年无记录时为 0 */
  busiestCount: number
  /** 有记录的类型，按场数从多到少（同数按内置类型顺序） */
  types: (ActivityTypeConfig & { count: number })[]
  /** 去过不止一次的地点里次数最多的（并列取最近去的）；没有重复去过的地点时为 null */
  topPlace: PlaceStat | null
  /** 评分最高的记录（最多 3 条，同分取较新的）；全年都没评分时为空 */
  topRated: Activity[]
  first: Activity | null
  last: Activity | null
  /** 周末（周六、周日）场次占比，0-1；无记录时为 0 */
  weekendShare: number
  /** 今年第一次去的省份（往年没去过），按今年场数从多到少 */
  newProvinces: { name: string; count: number }[]
  /** 照片墙：每条记录取第一张，按时间倒序，最多 9 张 */
  /** 照片墙：src 为照片引用（见 utils/photoRef），显示时再解析为 URL */
  photos: { activityId: string; src: string; title: string }[]
  /** 一起去得最多的同行人（并列取最近一起去的）；全年都没填同行人时为 null */
  topCompanion: { name: string; count: number } | null
  /** 用得最多的标签（规则同上） */
  topTag: { name: string; count: number } | null
  /** 花费统计（只计填写了花费的记录）；不放进分享海报 */
  cost: CostSummary
}

const yearOf = (a: Activity) => new Date(a.startTime).getFullYear()

function topLabel(list: readonly Activity[], field: 'companions' | 'tags') {
  const top = countLabels(list, field)[0]
  return top ? { name: top.name, count: top.count } : null
}

export function buildYearReview(all: readonly Activity[], year: number): YearReview {
  const list = all.filter((a) => yearOf(a) === year).sort((a, b) => a.startTime - b.startTime)
  const before = all.filter((a) => yearOf(a) < year)

  const monthly = Array.from({ length: 12 }, () => 0)
  const typeCounts = new Map<string, number>()
  const places = new Map<string, PlaceStat & { lastTime: number }>()
  let weekend = 0

  for (const a of list) {
    const d = new Date(a.startTime)
    monthly[d.getMonth()]++
    if (d.getDay() === 0 || d.getDay() === 6) weekend++
    const type = resolveType(a.type)
    typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1)

    const name = a.locationName.trim()
    if (name) {
      // 与足迹地图一致：同名且坐标相近视为同一地点，没有坐标时按名称合并
      const coord = coordKey(a)
      const key = coord ? `${name}@${coord}` : name
      const p = places.get(key)
      if (p) {
        p.count++
        p.lastTime = a.startTime
      } else {
        places.set(key, { name, coord, count: 1, lastTime: a.startTime })
      }
    }
  }

  const maxMonth = Math.max(...monthly)
  const busiestMonths = maxMonth > 0 ? monthly.flatMap((n, i) => (n === maxMonth ? [i] : [])) : []

  const types = getActivityTypes().map((t) => ({ ...t, count: typeCounts.get(t.value) ?? 0 }))
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count) // 稳定排序：同数保持内置类型顺序

  const repeated = [...places.values()].filter((p) => p.count > 1)
  repeated.sort((a, b) => b.count - a.count || b.lastTime - a.lastTime)
  const topPlace = repeated[0] ? { name: repeated[0].name, count: repeated[0].count, coord: repeated[0].coord } : null

  const rated = list.filter((a) => a.rating > 0)
  const bestRating = Math.max(0, ...rated.map((a) => a.rating))
  const topRated = rated
    .filter((a) => a.rating === bestRating)
    .sort((a, b) => b.startTime - a.startTime)
    .slice(0, 3)

  const provinceCounts = countByProvince(list)
  const visitedBefore = new Set(before.map((a) => a.province).filter(Boolean))
  const newProvinces = [...provinceCounts]
    .filter(([name]) => !visitedBefore.has(name))
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  const photos = list
    .filter((a) => a.photos.length > 0)
    .reverse()
    .slice(0, 9)
    .map((a) => ({ activityId: a.id, src: a.photos[0], title: a.title }))

  return {
    year,
    total: list.length,
    cities: countCities(list),
    provinces: provinceCounts.size,
    places: places.size,
    monthly,
    busiestMonths,
    busiestCount: maxMonth,
    types,
    topPlace,
    topRated,
    first: list[0] ?? null,
    last: list.length > 1 ? list[list.length - 1] : null,
    weekendShare: list.length ? weekend / list.length : 0,
    newProvinces,
    photos,
    topCompanion: topLabel(list, 'companions'),
    topTag: topLabel(list, 'tags'),
    cost: summarizeCost(list),
  }
}
