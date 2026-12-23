import type { Activity, ActivityFormData } from '../types'
import { repeatDetails } from './details'

/**
 * 「再记一次」：以已有记录为模板新建
 *
 * 沿用类型、名称、地点（含坐标、省市，足迹地图可直接使用）与标签；
 * 时间取当前时间，评分、花费、同行人、感受、照片属于那一次的体验，留空。
 */
export function repeatFormData(source: Activity, now = Date.now()): ActivityFormData {
  const startTime = new Date(now)
  startTime.setSeconds(0, 0) // 选择器精度为分钟
  return {
    title: source.title,
    type: source.type,
    startTime: startTime.getTime(),
    locationName: source.locationName,
    address: source.address,
    latitude: source.latitude,
    longitude: source.longitude,
    province: source.province,
    city: source.city,
    rating: 0,
    cost: null,
    companions: [],
    tags: [...source.tags],
    note: '',
    details: repeatDetails(source),
    photos: [],
  }
}
