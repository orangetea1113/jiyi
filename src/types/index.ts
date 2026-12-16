/** 活动类型枚举 */
export type ActivityType =
  | 'exhibition'
  | 'performance'
  | 'escape_room'
  | 'script_kill'
  | 'sightseeing'
  | 'other'

/** 单条活动记录 */
export interface Activity {
  id: string
  title: string
  type: ActivityType
  startTime: number // 毫秒时间戳
  locationName: string
  address: string
  latitude: number | null
  longitude: number | null
  /** 省级行政区全名（如「上海市」「四川省」，来自高德 POI 的 pname，用于足迹地图省份聚合） */
  province: string | null
  /** 城市名（来自高德 POI 的 cityname） */
  city: string | null
  rating: number // 0 表示未评分，1-5 为有效评分
  note: string
  photos: string[] // 照片 dataURL 数组（上传时压缩为 JPEG，见 utils/image）
  createdAt: number
  updatedAt: number
}

/** 创建/编辑表单数据（不含 id/时间戳） */
export type ActivityFormData = Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>
