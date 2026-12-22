/**
 * Node.js 入口：适合部署在国内云服务器 / 云函数（Cloudflare 的 workers.dev 域名在大陆经常无法访问）。
 *
 *   AMAP_KEY=你的Key ALLOWED_ORIGINS=https://你的站点 PORT=8787 node --experimental-strip-types proxy/src/node.ts
 *
 * 环境变量：
 * - AMAP_KEY：高德「Web服务」Key（必填）
 * - ALLOWED_ORIGINS：允许的站点，逗号分隔（必填）
 * - PORT：监听端口，默认 8787
 * - RATE_LIMIT：每个 IP 每分钟最多请求次数，默认 30
 * - TRUST_PROXY=1：部署在 Nginx 等反向代理之后时，用 X-Forwarded-For 取客户端 IP
 *
 * 需要 Node.js 22.6+（直接运行 TypeScript）；更低版本可先用 tsc / esbuild 编译。
 * 请在前面套 HTTPS（反向代理或云平台自带），GitHub Pages 是 HTTPS 站点，不能请求 http 接口。
 */
import { createServer } from 'node:http'
import { createHandler, memoryCache, memoryRateLimiter, parseOrigins } from './handler.ts'

const key = process.env.AMAP_KEY?.trim() ?? ''
const allowedOrigins = parseOrigins(process.env.ALLOWED_ORIGINS)
if (!key || allowedOrigins.length === 0) {
  console.error('请设置环境变量 AMAP_KEY 与 ALLOWED_ORIGINS')
  process.exit(1)
}
const trustProxy = process.env.TRUST_PROXY === '1'

const handle = createHandler({
  key,
  allowedOrigins,
  cache: memoryCache(),
  rateLimit: memoryRateLimiter(Number(process.env.RATE_LIMIT) || 30, 60_000),
  clientId: (req) => req.headers.get('X-Client-IP') ?? 'unknown',
})

const port = Number(process.env.PORT) || 8787

createServer(async (req, res) => {
  const forwarded = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() : ''
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') headers.set(k, v)
  }
  // 客户端 IP 由这里决定，忽略请求里伪造的同名头
  headers.set('X-Client-IP', forwarded || req.socket.remoteAddress || 'unknown')

  try {
    const response = await handle(
      new Request(`http://localhost${req.url ?? '/'}`, { method: req.method, headers }),
    )
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (err) {
    console.error(err)
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ status: '0', info: '代理内部错误' }))
  }
}).listen(port, () => {
  console.log(`高德代理已启动：http://localhost:${port}/v3/place/text，允许来源 ${allowedOrigins.join(', ')}`)
})
