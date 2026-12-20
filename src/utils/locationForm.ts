import type { AmapPoi } from '../services/amap'
import type { LocationFields } from '../types'

/**
 * 表单里的地点字段（新建 / 编辑记录、想去清单共用）
 */

/** 手动修改地点名称：之前搜索得到的坐标与省市不再可信，一并清空（未配置高德时没有坐标，原样保留） */
export function withLocationName<T extends LocationFields>(form: T, value: string, amapConfigured: boolean): T {
  return amapConfigured && form.latitude != null
    ? { ...form, locationName: value, latitude: null, longitude: null, province: null, city: null }
    : { ...form, locationName: value }
}

/** 选中高德 POI：回填坐标与省市（地址仅在为空时填充，尊重手动输入） */
export function withPoi<T extends LocationFields>(form: T, poi: AmapPoi): T {
  return {
    ...form,
    latitude: poi.latitude,
    longitude: poi.longitude,
    province: poi.province || null,
    city: poi.city || null,
    address: form.address.trim() ? form.address : poi.address,
  }
}

/** 选中 POI 后的提示文案（没有省份信息时为 null） */
export function poiToastText(poi: AmapPoi): string | null {
  if (!poi.province) return null
  const place = poi.province === poi.city ? poi.city : `${poi.province} ${poi.city}`
  return `已定位：${place}`
}
