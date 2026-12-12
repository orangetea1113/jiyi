import type { Activity } from '../types'

/**
 * 坐标归一化键（保留 3 位小数，约百米精度）：无坐标时返回 null。
 *
 * 足迹地图按「地点名 + 坐标键」聚合，地点列表页按同样规则过滤，
 * 保证地图卡片上的打卡次数与点进去看到的记录一致（同名不同城的连锁店不会混在一起）。
 */
export function coordKey(a: Pick<Activity, 'latitude' | 'longitude'>): string | null {
  if (a.latitude == null || a.longitude == null) return null
  return `${a.latitude.toFixed(3)},${a.longitude.toFixed(3)}`
}
