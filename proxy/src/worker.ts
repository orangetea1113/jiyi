/**
 * Cloudflare Worker 入口（wrangler.toml）。
 *
 * 环境变量：
 * - AMAP_KEY（Secret）：高德「Web服务」Key，`npx wrangler secret put AMAP_KEY` 设置
 * - ALLOWED_ORIGINS：允许的站点，逗号分隔
 * - LIMITER（可选）：Workers Rate Limiting 绑定；未配置时用单实例内存限流兜底
 */
import { createHandler, memoryRateLimiter, parseOrigins, type ResponseCache } from './handler'

interface Env {
  AMAP_KEY: string
  ALLOWED_ORIGINS: string
  LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

const fallbackLimiter = memoryRateLimiter(30, 60_000)

/** caches.default 只接受 URL 作为键 */
const edgeCache = (): ResponseCache => {
  const cache = (globalThis.caches as unknown as { default: Cache }).default
  return {
    match: async (key) => (await cache.match(key)) ?? undefined,
    put: (key, res) => cache.put(key, res),
  }
}

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    const handle = createHandler({
      key: env.AMAP_KEY,
      allowedOrigins: parseOrigins(env.ALLOWED_ORIGINS),
      cache: edgeCache(),
      clientId: (r) => r.headers.get('CF-Connecting-IP') ?? 'unknown',
      rateLimit: env.LIMITER
        ? async (id) => (await env.LIMITER!.limit({ key: id })).success
        : fallbackLimiter,
    })
    return handle(req)
  },
}
