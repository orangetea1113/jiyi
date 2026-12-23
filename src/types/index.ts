/** 内置活动类型 */
export type BuiltinActivityType =
  | 'exhibition'
  | 'performance'
  | 'escape_room'
  | 'script_kill'
  | 'sightseeing'
  | 'other'

/** 自定义类型的 id（见 constants/activityTypes 的 CUSTOM_TYPE_ID） */
export type CustomTypeId = `c-${string}`

/** 活动类型：内置类型或自定义类型 id */
export type ActivityType = BuiltinActivityType | CustomTypeId

/** 用户自定义的活动类型（见 store/useTypeStore） */
export interface CustomType {
  id: CustomTypeId
  /** 名称，最长 6 个字，不与其它类型重名 */
  label: string
  /** 一个 emoji */
  icon: string
  /** 主色，#rrggbb */
  color: string
  createdAt: number
  updatedAt: number
}

/*
 * 类型专属字段（见 utils/details）：只有内置的演出、密室、剧本杀、展览有；全部选填。
 * 记录上只保存与其类型对应的一组，全空时不保存。
 */
export type PerformanceGenre = 'drama' | 'musical' | 'concert' | 'festival' | 'standup' | 'dance' | 'opera' | 'other'

export interface PerformanceDetails {
  genre: PerformanceGenre | null
  /** 卡司（演员名字），规则同同行人，见 utils/labels */
  cast: string[]
  /** 座位，如「一楼 5 排 12 座」 */
  seat: string
}

export type ScareLevel = 'none' | 'mild' | 'medium' | 'heavy'

export interface EscapeRoomDetails {
  /** 是否通关；null 表示没填 */
  cleared: boolean | null
  /** 用时（分钟，正整数） */
  minutes: number | null
  scare: ScareLevel | null
}

export type ScriptGenre = 'mystery' | 'emotional' | 'fun' | 'mechanic' | 'horror' | 'faction'

export interface ScriptKillDetails {
  genre: ScriptGenre | null
  /** 我扮演的角色 */
  role: string
  /** 我是凶手 */
  murderer: boolean
  /** 结果：凶手为「藏住了」，平民为「盘对了」；null 表示没填 */
  won: boolean | null
  /** 时长（小时，最多一位小数） */
  hours: number | null
  dm: string
}

export interface ExhibitionDetails {
  /** 艺术家 / 主题，规则同同行人 */
  artists: string[]
}

export interface ActivityDetails {
  performance?: PerformanceDetails
  escape_room?: EscapeRoomDetails
  script_kill?: ScriptKillDetails
  exhibition?: ExhibitionDetails
}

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
  /** 类型专属字段（见上方 ActivityDetails） */
  details: ActivityDetails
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

/** 想去清单中的一项：还没去的活动 / 地点，去过后转成一条记录 */
export interface Wish {
  id: string
  title: string
  type: ActivityType
  locationName: string
  address: string
  latitude: number | null
  longitude: number | null
  province: string | null
  city: string | null
  /** 备注：为什么想去、开放时间、票价等 */
  note: string
  /** 截止日期（展期、演出期的最后一天），本地日期「2027-01-05」；null 表示没有截止。见 utils/wish */
  deadline: string | null
  createdAt: number
  updatedAt: number
}

/** 想去清单表单数据 */
export type WishFormData = Omit<Wish, 'id' | 'createdAt' | 'updatedAt'>

/** 地点相关字段（记录与想去清单共用，见 utils/locationForm） */
export type LocationFields = Pick<
  Activity,
  'locationName' | 'address' | 'latitude' | 'longitude' | 'province' | 'city'
>

/** 照片库中的一张照片 */
export interface PhotoRecord {
  id: string
  /** 压缩后的原图（JPEG，长边 1280px，见 utils/image） */
  blob: Blob
  /** 缩略图；旧数据迁移或导入时为 null，首次显示时生成并回写 */
  thumb: Blob | null
  createdAt: number
}
