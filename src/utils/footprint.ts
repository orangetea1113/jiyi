import { piecewise, interpolateRgb } from 'd3-interpolate'
import { PRIMARY_COLOR } from '../constants/activityTypes'
import { coordKey } from './location'
import type { Activity } from '../types'

/** 同一地点的打卡记录 */
export interface LocationGroup {
  /** 地点名 + 归一化坐标，作为分组键 */
  key: string
  locationName: string
  /** 归一化坐标键，跳转地点列表时用于精确过滤 */
  coord: string
  address: string
  latitude: number
  longitude: number
  activities: Activity[]
}

/**
 * 按地点聚合有坐标的记录：同名且坐标相近（约百米内）视为同一地点，
 * 同名不同城的连锁店不会被合并。
 */
export function groupByLocation(activities: Activity[]): LocationGroup[] {
  const map = new Map<string, LocationGroup>()
  for (const a of activities) {
    const coord = coordKey(a)
    if (!a.locationName || coord === null || a.latitude == null || a.longitude == null) continue
    const key = `${a.locationName}@${coord}`
    const group = map.get(key)
    if (group) {
      group.activities.push(a)
    } else {
      map.set(key, {
        key,
        locationName: a.locationName,
        coord,
        address: a.address,
        latitude: a.latitude,
        longitude: a.longitude,
        activities: [a],
      })
    }
  }
  return Array.from(map.values())
}

/** 按省份统计打卡次数（省名为高德返回的全称，与地图数据一致，如「上海市」「广西壮族自治区」） */
export function countByProvince(activities: Activity[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const a of activities) {
    if (a.province) counts.set(a.province, (counts.get(a.province) ?? 0) + 1)
  }
  return counts
}

/** 去过的城市数 */
export const countCities = (activities: Activity[]) =>
  new Set(activities.map((a) => a.city).filter(Boolean)).size

/** 热力色阶：浅粉 → 品牌红；深色模式从暗红起步（与 index.css 的 --jiyi-heat-* 一致） */
const heatScales = {
  light: piecewise(interpolateRgb, ['#fcebeb', '#f7c1c1', PRIMARY_COLOR]),
  dark: piecewise(interpolateRgb, ['#4a2328', '#8f2532', PRIMARY_COLOR]),
}

/**
 * 省份热力填充色：0 次返回 null（使用底图颜色）。
 * 按 √(count / max) 取色：个人足迹通常集中在一两个城市，线性取色会让其它省份几乎看不出颜色，
 * 平方根能拉开低次数之间的差别。
 */
export function heatColor(count: number, max: number, theme: 'light' | 'dark' = 'light'): string | null {
  if (count <= 0 || max <= 0) return null
  return heatScales[theme](Math.sqrt(Math.min(1, count / max)))
}

/** 地点散点半径（px）：1 次 5px，每多 1 次 +1px，10 次封顶 */
export const pointRadius = (count: number) => 4 + Math.min(Math.max(count, 1), 10)
