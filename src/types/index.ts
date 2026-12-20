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
  /** 花费（元，最多两位小数）：0 表示免费，null 表示没有填写。见 utils/cost */
  cost: number | null
  /** 同行人（名字或称呼），见 utils/labels */
  companions: string[]
  /** 自定义标签（不含「#」），见 utils/labels */
  tags: string[]
  note: string
  /**
   * 照片引用：照片库（IndexedDB photos 存储）中的 id，
   * 或可直接显示的 URL（示例数据的内联 SVG）。见 utils/photoRef
   */
  photos: string[]
  createdAt: number
  updatedAt: number
}

/** 创建/编辑表单数据（不含 id/时间戳） */
export type ActivityFormData = Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>

/** 照片库中的一张照片 */
export interface PhotoRecord {
  id: string
  /** 压缩后的原图（JPEG，长边 1280px，见 utils/image） */
  blob: Blob
  /** 缩略图；旧数据迁移或导入时为 null，首次显示时生成并回写 */
  thumb: Blob | null
  createdAt: number
}
