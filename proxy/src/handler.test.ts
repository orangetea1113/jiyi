import { describe, expect, it, vi } from 'vitest'
import {
  createHandler,
  memoryCache,
  memoryRateLimiter,
  originAllowed,
  parseOrigins,
  type ProxyConfig,
} from './handler'

const SITE = 'https://example.github.io'

const upstreamBody = {
  status: '1',
  info: 'OK',
  infocode: '10000',
  count: '1',
  suggestion: {},
  pois: [
    {
      id: 'B0',
      name: '静安寺',
      address: '南京西路1686号',
      pname: '上海市',
      cityname: '上海市',
      adname: '静安区',
      location: '121.445,31.223',
      tel: '021-xxx',
    },
  ],
}

function setup(over: Partial<ProxyConfig> = {}, body: unknown = upstreamBody, init: ResponseInit = {}) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), init))
  const handle = createHandler({
    key: 'secret-key',
    allowedOrigins: [SITE, 'http://localhost:*'],
    fetch: fetch as unknown as typeof globalThis.fetch,
    ...over,
  })
  return { handle, fetch }
}

const req = (path: string, { origin = SITE, method = 'GET' }: { origin?: string | null; method?: string } = {}) =>
  new Request(`https://proxy.test${path}`, {
    method,
    headers: origin ? { Origin: origin } : {},
  })

describe('来源校验', () => {
  it('解析来源列表', () => {
    expect(parseOrigins(' https://a.com/, http://localhost:* \n https://b.com')).toEqual([
      'https://a.com',
      'http://localhost:*',
      'https://b.com',
    ])
    expect(parseOrigins(undefined)).toEqual([])
  })

  it('精确匹配与端口通配', () => {
    const rules = [SITE, 'http://localhost:*']
    expect(originAllowed(SITE, rules)).toBe(true)
    expect(originAllowed('http://localhost:5173', rules)).toBe(true)
    expect(originAllowed('http://localhost', rules)).toBe(true)
    expect(originAllowed('http://localhost.evil.com', rules)).toBe(false)
    expect(originAllowed('https://example.github.io.evil.com', rules)).toBe(false)
    expect(originAllowed(null, rules)).toBe(false)
  })

  it('其他网站、没有 Origin 的请求被拒绝，且不转发', async () => {
    const { handle, fetch } = setup()
    expect((await handle(req('/v3/place/text?keywords=a', { origin: 'https://evil.com' }))).status).toBe(403)
    expect((await handle(req('/v3/place/text?keywords=a', { origin: null }))).status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('转发', () => {
  it('加上 Key、固定参数转发，结果只保留需要的字段，带 CORS 头', async () => {
    const { handle, fetch } = setup()
    const res = await handle(req('/v3/place/text?keywords=%20静安寺%20&city=上海&key=attacker&offset=999'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(SITE)
    expect(res.headers.get('Vary')).toBe('Origin')

    const url = new URL((fetch.mock.calls[0] as unknown as [string])[0])
    expect(url.origin + url.pathname).toBe('https://restapi.amap.com/v3/place/text')
    expect(url.searchParams.get('key')).toBe('secret-key')
    expect(url.searchParams.get('keywords')).toBe('静安寺')
    expect(url.searchParams.get('city')).toBe('上海')
    expect(url.searchParams.get('offset')).toBe('10')

    const data = await res.json()
    expect(data.pois[0]).toEqual({
      name: '静安寺',
      address: '南京西路1686号',
      pname: '上海市',
      cityname: '上海市',
      adname: '静安区',
      location: '121.445,31.223',
    })
    expect(JSON.stringify(data)).not.toContain('secret-key')
  })

  it('预检请求', async () => {
    const { handle } = setup()
    const res = await handle(req('/v3/place/text', { method: 'OPTIONS' }))
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('GET')
  })

  it('只开放地点搜索一个接口、只支持 GET', async () => {
    const { handle, fetch } = setup()
    expect((await handle(req('/v3/geocode/geo?address=a'))).status).toBe(404)
    expect((await handle(req('/v3/place/text?keywords=a', { method: 'POST' }))).status).toBe(405)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('参数校验：缺关键词、过长', async () => {
    const { handle } = setup()
    expect((await handle(req('/v3/place/text?keywords=%20'))).status).toBe(400)
    const long = await handle(req(`/v3/place/text?keywords=${'字'.repeat(51)}`))
    expect(long.status).toBe(400)
    expect((await long.json()).info).toBe('搜索关键词太长')
  })

  it('未配置 Key 时返回错误', async () => {
    const { handle } = setup({ key: '' })
    expect((await handle(req('/v3/place/text?keywords=a'))).status).toBe(500)
  })

  it('高德业务错误（如额度用完）原样返回 info', async () => {
    const { handle } = setup({}, { status: '0', info: 'DAILY_QUERY_OVER_LIMIT', infocode: '10003' })
    const res = await handle(req('/v3/place/text?keywords=a'))
    expect(res.status).toBe(200)
    expect((await res.json()).info).toBe('DAILY_QUERY_OVER_LIMIT')
  })

  it('上游网络错误、HTTP 错误、格式错误返回 502', async () => {
    const broken = createHandler({
      key: 'k',
      allowedOrigins: [SITE],
      fetch: (async () => {
        throw new Error('down')
      }) as unknown as typeof fetch,
    })
    expect((await broken(req('/v3/place/text?keywords=a'))).status).toBe(502)
    expect((await setup({}, {}, { status: 503 }).handle(req('/v3/place/text?keywords=a'))).status).toBe(502)

    const notJson = createHandler({
      key: 'k',
      allowedOrigins: [SITE],
      fetch: (async () => new Response('<html>')) as unknown as typeof fetch,
    })
    expect((await notJson(req('/v3/place/text?keywords=a'))).status).toBe(502)
  })
})

describe('缓存与限流', () => {
  it('相同搜索命中缓存，不再请求高德；失败结果不缓存', async () => {
    const cache = memoryCache()
    const { handle, fetch } = setup({ cache })
    const first = await handle(req('/v3/place/text?keywords=静安寺'))
    expect(first.headers.get('X-Cache')).toBe('MISS')
    const second = await handle(req('/v3/place/text?keywords=%20静安寺'))
    expect(second.headers.get('X-Cache')).toBe('HIT')
    expect(second.headers.get('Access-Control-Allow-Origin')).toBe(SITE)
    expect((await second.json()).pois[0].name).toBe('静安寺')
    expect(fetch).toHaveBeenCalledTimes(1)

    const err = setup({ cache: memoryCache() }, { status: '0', info: 'INVALID_USER_KEY' })
    await err.handle(req('/v3/place/text?keywords=a'))
    await err.handle(req('/v3/place/text?keywords=a'))
    expect(err.fetch).toHaveBeenCalledTimes(2)
  })

  it('超过限流返回 429；缓存命中不计入', async () => {
    const limiter = memoryRateLimiter(1, 60_000)
    const { handle, fetch } = setup({ rateLimit: limiter, cache: memoryCache() })
    expect((await handle(req('/v3/place/text?keywords=a'))).status).toBe(200)
    expect((await handle(req('/v3/place/text?keywords=a'))).status).toBe(200) // 缓存命中
    const limited = await handle(req('/v3/place/text?keywords=b'))
    expect(limited.status).toBe(429)
    expect((await limited.json()).info).toBe('请求太频繁，请稍后再试')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('内存限流按窗口重置、按客户端区分', () => {
    let t = 0
    const limit = memoryRateLimiter(2, 1000, () => t)
    expect([limit('a'), limit('a'), limit('a'), limit('b')]).toEqual([true, true, false, true])
    t = 1000
    expect(limit('a')).toBe(true)
  })

  it('内存缓存过期与容量上限', async () => {
    let t = 0
    const cache = memoryCache(2, () => t)
    const put = (k: string) => cache.put(k, new Response(k, { headers: { 'Cache-Control': 'max-age=10' } }))
    await put('a')
    await put('b')
    await put('c')
    expect(await cache.match('a')).toBeUndefined()
    expect(await (await cache.match('c'))!.text()).toBe('c')
    t = 10_000
    expect(await cache.match('c')).toBeUndefined()
  })
})
