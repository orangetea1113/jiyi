/**
 * 高德地点搜索代理：前端不再携带 Key，由代理在服务端加上 Key 转发到高德。
 *
 * 只用标准的 Request / Response / fetch，Cloudflare Worker（worker.ts）与 Node.js（node.ts）共用。
 *
 * 防滥用：
 * - 只转发 /v3/place/text 一个接口，参数白名单（keywords、city），其余参数固定
 * - 校验 Origin：只接受配置的站点（防止别的网站直接拿来用；非浏览器客户端可以伪造 Origin，靠限流兜底）
 * - 按 IP 限流
 * - 相同的搜索缓存一天，减少对高德额度的消耗
 */

export const UPSTREAM = 'https://restapi.amap.com'
export const SEARCH_PATH = '/v3/place/text'

export const MAX_KEYWORDS = 50
export const MAX_CITY = 20
/** 成功结果的缓存时长（秒） */
export const CACHE_TTL = 24 * 60 * 60
const UPSTREAM_TIMEOUT_MS = 8000

/** 缓存接口（Cloudflare 的 caches.default 或 Node 下的内存缓存） */
export interface ResponseCache {
  match(key: string): Promise<Response | undefined>
  put(key: string, res: Response): Promise<void>
}

export interface ProxyConfig {
  /** 高德「Web服务」Key */
  key: string
  /**
   * 允许的来源，如 https://example.github.io。
   * 端口可写 *，如 http://localhost:*（本地开发）。
   */
  allowedOrigins: readonly string[]
  /** 按客户端标识限流：返回 false 表示超限 */
  rateLimit?: (clientId: string) => Promise<boolean> | boolean
  cache?: ResponseCache
  /** 测试时注入 */
  fetch?: typeof fetch
  /** 取客户端 IP（各平台的请求头不同） */
  clientId?: (req: Request) => string
}

/** 逗号 / 空白分隔的来源列表 */
export const parseOrigins = (raw: string | undefined): string[] =>
  (raw ?? '')
    .split(/[\s,]+/)
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)

export function originAllowed(origin: string | null, allowed: readonly string[]): boolean {
  if (!origin) return false
  return allowed.some((rule) => {
    if (rule === origin) return true
    if (rule.endsWith(':*')) {
      const base = rule.slice(0, -2)
      return origin === base || new RegExp(`^${escapeRegExp(base)}:\\d{1,5}$`).test(origin)
    }
    return false
  })
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 与高德一致的错误格式（status: '0' + info），前端可以直接显示 info */
function amapError(info: string, httpStatus: number, headers: HeadersInit = {}) {
  return json({ status: '0', info }, httpStatus, headers)
}

function json(body: unknown, status: number, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  })
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

interface UpstreamPoi {
  name?: unknown
  address?: unknown
  pname?: unknown
  cityname?: unknown
  adname?: unknown
  location?: unknown
}

/** 只保留前端用到的字段，减小响应体积 */
function slim(data: { status?: unknown; info?: unknown; infocode?: unknown; pois?: unknown }) {
  const pois = Array.isArray(data.pois) ? (data.pois as UpstreamPoi[]) : []
  return {
    status: String(data.status ?? '0'),
    info: String(data.info ?? ''),
    infocode: data.infocode === undefined ? undefined : String(data.infocode),
    pois: pois.map((p) => ({
      name: p.name,
      address: p.address,
      pname: p.pname,
      cityname: p.cityname,
      adname: p.adname,
      location: p.location,
    })),
  }
}

export function createHandler(config: ProxyConfig) {
  const doFetch = config.fetch ?? fetch
  const clientId = config.clientId ?? (() => 'anonymous')

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const origin = req.headers.get('Origin')
    const allowed = originAllowed(origin, config.allowedOrigins)

    if (url.pathname !== SEARCH_PATH) return amapError('not found', 404)
    if (!allowed) return amapError('来源不允许', 403)
    const cors = corsHeaders(origin!)

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'GET') return amapError('只支持 GET', 405, { ...cors, Allow: 'GET, OPTIONS' })
    if (!config.key) return amapError('代理未配置高德 Key', 500, cors)

    const keywords = (url.searchParams.get('keywords') ?? '').trim()
    const city = (url.searchParams.get('city') ?? '').trim()
    if (!keywords) return amapError('缺少搜索关键词', 400, cors)
    if ([...keywords].length > MAX_KEYWORDS || [...city].length > MAX_CITY) {
      return amapError('搜索关键词太长', 400, cors)
    }

    // 缓存键不含 Key；参数按固定顺序拼接，同一搜索命中同一条缓存
    const query = new URLSearchParams({ keywords, offset: '10', page: '1', extensions: 'base' })
    if (city) query.set('city', city)
    const cacheKey = `${UPSTREAM}${SEARCH_PATH}?${query.toString()}`

    const cached = await config.cache?.match(cacheKey)
    if (cached) return withHeaders(cached, { ...cors, 'X-Cache': 'HIT' })

    if (config.rateLimit && !(await config.rateLimit(clientId(req)))) {
      return amapError('请求太频繁，请稍后再试', 429, { ...cors, 'Retry-After': '60' })
    }

    query.set('key', config.key)
    let upstream: Response
    try {
      upstream = await doFetch(`${UPSTREAM}${SEARCH_PATH}?${query.toString()}`, {
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      })
    } catch {
      return amapError('高德接口连接失败', 502, cors)
    }
    if (!upstream.ok) return amapError(`高德接口请求失败（HTTP ${upstream.status}）`, 502, cors)

    let data: ReturnType<typeof slim>
    try {
      data = slim(await upstream.json())
    } catch {
      return amapError('高德接口返回格式错误', 502, cors)
    }

    const body = JSON.stringify(data)
    // 只缓存成功结果；Key 无效、额度用完等错误不缓存，修复后立即恢复
    if (data.status === '1' && config.cache) {
      await config.cache.put(
        cacheKey,
        new Response(body, {
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${CACHE_TTL}` },
        }),
      )
    }
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors, 'X-Cache': 'MISS' },
    })
  }
}

function withHeaders(res: Response, headers: Record<string, string>): Response {
  const h = new Headers(res.headers)
  h.delete('Cache-Control')
  for (const [k, v] of Object.entries(headers)) h.set(k, v)
  return new Response(res.body, { status: res.status, headers: h })
}

/**
 * 固定窗口限流（单实例内存版）：每个客户端每个窗口最多 limit 次。
 * Node 部署直接使用；Cloudflare 上作为未配置 Rate Limiting 绑定时的兜底（只在同一实例内生效）。
 */
export function memoryRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, { start: number; count: number }>()
  return (id: string): boolean => {
    const t = now()
    // 顺手清理过期条目，防止内存无限增长
    if (hits.size > 10_000) for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k)
    const h = hits.get(id)
    if (!h || t - h.start >= windowMs) {
      hits.set(id, { start: t, count: 1 })
      return true
    }
    h.count += 1
    return h.count <= limit
  }
}

/** 内存缓存（Node 部署用），最多 max 条，过期按 Cache-Control 的 max-age */
export function memoryCache(max = 2000, now: () => number = Date.now): ResponseCache {
  const store = new Map<string, { body: string; headers: [string, string][]; expires: number }>()
  return {
    async match(key) {
      const e = store.get(key)
      if (!e) return undefined
      if (e.expires <= now()) {
        store.delete(key)
        return undefined
      }
      // 读到时移到末尾，近似 LRU
      store.delete(key)
      store.set(key, e)
      return new Response(e.body, { headers: e.headers })
    },
    async put(key, res) {
      const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('Cache-Control') ?? '')?.[1] ?? CACHE_TTL)
      store.set(key, { body: await res.text(), headers: [...res.headers], expires: now() + maxAge * 1000 })
      while (store.size > max) store.delete(store.keys().next().value!)
    },
  }
}
