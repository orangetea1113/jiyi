import type { Activity } from '../types'

/**
 * 高德地图 URI API 链接（https://lbs.amap.com/api/uri-api/summary），不需要 Key。
 * callnative=1：手机上装了高德地图 App 时尝试直接打开 App，否则打开网页版。
 * 记录的坐标来自高德 POI，本身就是 GCJ-02（coordinate=gaode），无需转换。
 */
const AMAP_URI = 'https://uri.amap.com'
const SRC = 'jiyi'

type Place = Pick<Activity, 'title' | 'locationName' | 'address' | 'latitude' | 'longitude' | 'city'>

const hasCoord = (p: Place): p is Place & { latitude: number; longitude: number } =>
  p.latitude != null && p.longitude != null

const placeName = (p: Place) => p.locationName.trim() || p.title.trim()

/** 地图上显示的位置：有坐标时标点，否则按地点名 / 地址搜索；什么都没有时返回 null */
export function amapViewUrl(p: Place): string | null {
  if (hasCoord(p)) {
    const params = new URLSearchParams({
      position: `${p.longitude},${p.latitude}`,
      name: placeName(p),
      src: SRC,
      coordinate: 'gaode',
      callnative: '1',
    })
    return `${AMAP_URI}/marker?${params}`
  }
  const keyword = [p.locationName.trim(), p.address.trim()].filter(Boolean).join(' ')
  if (!keyword) return null
  const params = new URLSearchParams({ keyword, src: SRC, callnative: '1' })
  if (p.city) params.set('city', p.city)
  return `${AMAP_URI}/search?${params}`
}

/** 导航到这里（起点为当前位置）；没有坐标时返回 null */
export function amapNavigationUrl(p: Place): string | null {
  if (!hasCoord(p)) return null
  const params = new URLSearchParams({
    to: `${p.longitude},${p.latitude},${placeName(p)}`,
    src: SRC,
    coordinate: 'gaode',
    callnative: '1',
  })
  return `${AMAP_URI}/navigation?${params}`
}

/** 复制用的地址文本：「地点名 地址」，都为空时返回空串 */
export const addressText = (p: Place) =>
  [p.locationName.trim(), p.address.trim()].filter(Boolean).join(' ')
