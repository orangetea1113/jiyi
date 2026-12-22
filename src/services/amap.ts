/**
 * 高德地图 Web 服务 API 封装
 *
 * 职责边界（混合架构）：
 * - 录入阶段：本模块负责「地名 → 结构化地点」（名称 + GCJ-02 坐标 + 省市区）
 * - 展示阶段：由 d3-geo 绘制 SVG 地图（components/FootprintMap），不加载高德地图 SDK
 *
 * 两种接入方式（项目根目录 .env.local 或 CI 环境变量）：
 * - VITE_AMAP_PROXY=https://你的代理地址（推荐线上使用）：请求发给 proxy/ 里的代理，由代理加上 Key，
 *   Key 不出现在前端代码里
 * - VITE_AMAP_KEY=你的Key（本地开发方便）：浏览器直接请求高德，Key 会被打包进前端代码
 * 两者都配置时使用代理。
 * Key 申请：https://console.amap.com（创建应用 → 添加 Key → 服务平台选「Web服务」）
 * 个人开发者认证后，搜索类 API 约每日 5000 次免费额度，个人记录 App 足够。
 *
 * 坐标系说明：返回的坐标为 GCJ-02（国测局坐标），与阿里 DataV GeoJSON
 * 天然匹配，全国尺度展示无需纠偏。
 */

const AMAP_PROXY = ((import.meta.env.VITE_AMAP_PROXY as string | undefined) ?? '').trim().replace(/\/+$/, '')
// 配置了代理就不再读取 Key：避免两者都设置时 Key 仍被打包进前端
const AMAP_KEY = AMAP_PROXY ? '' : ((import.meta.env.VITE_AMAP_KEY as string | undefined) ?? '').trim()
const AMAP_BASE = AMAP_PROXY || 'https://restapi.amap.com'

/** 是否可以使用地点搜索（未配置代理或 Key 时降级为手动输入） */
export const AMAP_CONFIGURED = AMAP_PROXY.length > 0 || AMAP_KEY.length > 0

/** POI 结构化结果 */
export interface AmapPoi {
  /** 地点名称，如「静安寺」 */
  name: string
  /** 详细地址 */
  address: string
  /** 省级全名，如「上海市」「四川省」 */
  province: string
  /** 城市名 */
  city: string
  /** 区县名 */
  district: string
  latitude: number
  longitude: number
}

interface AmapPlaceResponse {
  status: string
  info: string
  infocode?: string
  pois?: {
    name: string
    address?: string | []
    pname?: string | []
    cityname?: string | []
    adname?: string | []
    /** "经度,纬度" 字符串 */
    location?: string
  }[]
}

/**
 * POI 关键字搜索（v3/place/text）
 * @param keywords 搜索关键词，如「静安寺」「上海大剧院」
 * @param options.city 可选城市限定（提升结果精度），如「上海」
 * @param options.signal 用于取消过期请求
 */
export async function searchPoi(
  keywords: string,
  options: { city?: string; signal?: AbortSignal } = {},
): Promise<AmapPoi[]> {
  const { city, signal } = options
  if (!AMAP_CONFIGURED) return []

  const params = new URLSearchParams({
    keywords,
    offset: '10',
    page: '1',
    extensions: 'base',
  })
  if (city) params.set('city', city)
  // 走代理时由代理加 Key
  if (AMAP_KEY) params.set('key', AMAP_KEY)

  let res: Response
  try {
    res = await fetch(`${AMAP_BASE}/v3/place/text?${params.toString()}`, { signal })
  } catch (err) {
    // 取消请求原样抛出，由调用方忽略；断网等网络错误换成可读提示（PWA 离线打开时很常见）
    if (signal?.aborted) throw err
    throw new Error(globalThis.navigator?.onLine === false ? '当前处于离线状态' : '网络连接失败')
  }
  if (!res.ok) {
    // 代理的错误（限流、来源不允许等）与高德同格式，带可读的 info
    const info = await res
      .json()
      .then((d: Partial<AmapPlaceResponse>) => (typeof d.info === 'string' ? d.info : ''))
      .catch(() => '')
    throw new Error(info ? `地点搜索失败：${info}` : `高德接口请求失败（HTTP ${res.status}）`)
  }

  const data: AmapPlaceResponse = await res.json()
  if (data.status !== '1') throw new Error(`高德接口错误：${data.info}`)

  const result: AmapPoi[] = []
  for (const p of data.pois ?? []) {
    const [lng, lat] = (p.location ?? '').split(',').map(Number)
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
    result.push({
      name: p.name,
      // 高德在字段缺失时会返回空数组 [] 而不是空字符串
      address: asText(p.address),
      province: asText(p.pname),
      city: asText(p.cityname),
      district: asText(p.adname),
      latitude: lat,
      longitude: lng,
    })
  }
  return result
}

const asText = (v: unknown): string => (typeof v === 'string' ? v : '')
