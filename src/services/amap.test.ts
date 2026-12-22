import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Key / 代理地址在模块加载时读取，每个用例按需设置环境变量后重新导入 */
async function loadAmap(key = 'test-key', proxy = '') {
  vi.stubEnv('VITE_AMAP_KEY', key)
  vi.stubEnv('VITE_AMAP_PROXY', proxy)
  vi.resetModules()
  return import('./amap')
}

const mockFetch = (body: unknown, init: { ok?: boolean; status?: number } = {}) => {
  const fn = vi.fn(async (_url: string) => ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
  }))
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('searchPoi', () => {
  beforeEach(() => vi.unstubAllGlobals())

  it('returns [] without calling the API when no key is configured', async () => {
    const fetch = mockFetch({})
    const amap = await loadAmap('   ')
    expect(amap.AMAP_CONFIGURED).toBe(false)
    expect(await amap.searchPoi('静安寺')).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends key, keywords and optional city', async () => {
    const fetch = mockFetch({ status: '1', info: 'OK', pois: [] })
    const { searchPoi } = await loadAmap()
    await searchPoi('静安寺', { city: '上海' })

    const url = new URL(fetch.mock.calls[0][0])
    expect(url.origin + url.pathname).toBe('https://restapi.amap.com/v3/place/text')
    expect(url.searchParams.get('key')).toBe('test-key')
    expect(url.searchParams.get('keywords')).toBe('静安寺')
    expect(url.searchParams.get('city')).toBe('上海')
  })

  it('parses POIs, turning AMap empty arrays into empty strings', async () => {
    mockFetch({
      status: '1',
      info: 'OK',
      pois: [
        { name: '静安寺', address: '南京西路1686号', pname: '上海市', cityname: '上海市', adname: '静安区', location: '121.445,31.2235' },
        { name: '无地址地点', address: [], pname: [], cityname: [], adname: [], location: '116.4,39.9' },
      ],
    })
    const { searchPoi } = await loadAmap()
    expect(await searchPoi('x')).toEqual([
      { name: '静安寺', address: '南京西路1686号', province: '上海市', city: '上海市', district: '静安区', latitude: 31.2235, longitude: 121.445 },
      { name: '无地址地点', address: '', province: '', city: '', district: '', latitude: 39.9, longitude: 116.4 },
    ])
  })

  it('drops POIs without a valid location', async () => {
    mockFetch({ status: '1', info: 'OK', pois: [{ name: 'a' }, { name: 'b', location: 'abc' }, { name: 'c', location: '1,2' }] })
    const { searchPoi } = await loadAmap()
    expect((await searchPoi('x')).map((p) => p.name)).toEqual(['c'])
  })

  it('throws readable errors for HTTP failures and API errors', async () => {
    mockFetch({}, { ok: false, status: 502 })
    let amap = await loadAmap()
    await expect(amap.searchPoi('x')).rejects.toThrow('HTTP 502')

    mockFetch({ status: '0', info: 'INVALID_USER_KEY' })
    amap = await loadAmap()
    await expect(amap.searchPoi('x')).rejects.toThrow('INVALID_USER_KEY')
  })

  it('turns network failures into readable errors, distinguishing offline', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    const { searchPoi } = await loadAmap()

    vi.stubGlobal('navigator', { onLine: true })
    await expect(searchPoi('x')).rejects.toThrow('网络连接失败')

    vi.stubGlobal('navigator', { onLine: false })
    await expect(searchPoi('x')).rejects.toThrow('当前处于离线状态')
  })

  it('rethrows the original error when the request was aborted', async () => {
    const abortError = new DOMException('Aborted', 'AbortError')
    vi.stubGlobal('fetch', vi.fn(async () => { throw abortError }))
    const { searchPoi } = await loadAmap()
    const controller = new AbortController()
    controller.abort()
    await expect(searchPoi('x', { signal: controller.signal })).rejects.toBe(abortError)
  })

  describe('通过代理', () => {
    it('请求发给代理，不带 Key（即使也配置了 Key）', async () => {
      const fetch = mockFetch({ status: '1', info: 'OK', pois: [] })
      const amap = await loadAmap('leaked-key', 'https://proxy.example.com/')
      expect(amap.AMAP_CONFIGURED).toBe(true)
      await amap.searchPoi('静安寺', { city: '上海' })

      const url = new URL(fetch.mock.calls[0][0])
      expect(url.origin + url.pathname).toBe('https://proxy.example.com/v3/place/text')
      expect(url.searchParams.get('key')).toBeNull()
      expect(url.searchParams.get('keywords')).toBe('静安寺')
      expect(url.searchParams.get('city')).toBe('上海')
    })

    it('只配置代理也可以使用', async () => {
      mockFetch({ status: '1', info: 'OK', pois: [{ name: 'c', location: '1,2' }] })
      const amap = await loadAmap('', 'https://proxy.example.com')
      expect(amap.AMAP_CONFIGURED).toBe(true)
      expect(await amap.searchPoi('x')).toHaveLength(1)
    })

    it('代理返回的错误显示其中的说明（如限流）', async () => {
      mockFetch({ status: '0', info: '请求太频繁，请稍后再试' }, { ok: false, status: 429 })
      const amap = await loadAmap('', 'https://proxy.example.com')
      await expect(amap.searchPoi('x')).rejects.toThrow('地点搜索失败：请求太频繁，请稍后再试')
    })
  })
})
