# 高德 Key 代理

前端直接调用高德「Web服务」接口时，Key 会被打包进网页代码，任何人都能拿去消耗每日额度。
这个代理在服务端保存 Key：前端把搜索请求发给代理，代理加上 Key 转发给高德，再把结果返回。

- 只转发地点搜索 `GET /v3/place/text`（参数只接受 `keywords`、`city`，其余固定），其他路径返回 404
- 只接受 `ALLOWED_ORIGINS` 里的站点发起的请求（防止别的网站直接拿来用）
- 按 IP 限流（默认每分钟 30 次），超出返回 429
- 相同的搜索在代理上缓存一天，不重复消耗额度；失败结果不缓存
- 错误与高德同格式（`{"status":"0","info":"..."}`），前端会直接显示说明

> Origin 校验只能挡住浏览器里的其他网站；脚本可以伪造 Origin，这部分靠限流和缓存兜底。
> 仍建议在高德控制台关注调用量。

核心逻辑在 `src/handler.ts`，只依赖标准的 `fetch` / `Request` / `Response`，测试见 `src/handler.test.ts`
（在项目根目录 `npm test` 时一起运行）。

## 部署方式一：Cloudflare Worker

免费额度（每天 10 万次请求）对个人使用足够，不需要服务器。

> **注意**：Cloudflare 默认分配的 `*.workers.dev` 域名在中国大陆经常无法访问。
> 如果用户主要在大陆，请给 Worker 绑定自己的域名（Cloudflare 控制台 → Worker → 设置 → 域和路由），
> 或改用下面的 Node.js 方式部署在国内服务器上。

```bash
cd proxy
npx wrangler login                 # 浏览器登录 Cloudflare 账号
npx wrangler secret put AMAP_KEY   # 按提示粘贴高德 Key（加密保存，不写进代码）
npx wrangler deploy                # 部署，输出代理地址
```

允许的站点在 `wrangler.toml` 的 `ALLOWED_ORIGINS` 中修改（逗号分隔，不带路径，例如
`https://orangetea1113.github.io`；本地开发可加 `http://localhost:*`），改后重新 `npx wrangler deploy`。

限流：默认使用单实例内存计数（Cloudflare 会把请求分到多个实例，限制偏宽松）。需要严格限流时，
按 [Rate Limiting 文档](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
在 `wrangler.toml` 中添加名为 `LIMITER` 的绑定，代码会自动使用。

## 部署方式二：Node.js

适合国内云服务器、轻量应用服务器或支持自定义运行时的云函数。需要 Node.js 22.6 及以上。

```bash
AMAP_KEY=你的Key \
ALLOWED_ORIGINS=https://orangetea1113.github.io \
PORT=8787 \
node --experimental-strip-types proxy/src/node.ts
```

| 变量 | 说明 |
| --- | --- |
| `AMAP_KEY` | 高德「Web服务」Key（必填） |
| `ALLOWED_ORIGINS` | 允许的站点，逗号分隔（必填） |
| `PORT` | 监听端口，默认 8787 |
| `RATE_LIMIT` | 每个 IP 每分钟最多请求次数，默认 30 |
| `TRUST_PROXY` | 设为 `1` 时从 `X-Forwarded-For` 取客户端 IP（部署在 Nginx 等反向代理之后时使用） |

GitHub Pages 是 HTTPS 站点，浏览器不允许它请求 http 接口，所以前面必须有 HTTPS
（Nginx / Caddy 反向代理，或云平台自带的 HTTPS 网关）。缓存和限流计数都在内存里，重启后清空。

## 前端接入

代理地址（不带路径，例如 `https://amap.example.com`）配置为构建变量 `VITE_AMAP_PROXY`：

- 本地：写在项目根目录 `.env.local`
- 线上：GitHub 仓库 Settings → Secrets and variables → Actions → **Variables** 新建 `VITE_AMAP_PROXY`，
  然后在 Actions 页面手动运行 CI 重新部署

确认线上地点搜索正常后，删除仓库 Secret `VITE_AMAP_KEY`，并在高德控制台重置旧 Key（旧 Key 已经随前端代码公开过），
新 Key 只配置在代理上。

## 自测

```bash
# 允许的来源：返回搜索结果，响应头带 Access-Control-Allow-Origin
curl -H "Origin: https://orangetea1113.github.io" "https://你的代理地址/v3/place/text?keywords=静安寺"
# 没有 Origin 或其他来源：403
curl "https://你的代理地址/v3/place/text?keywords=静安寺"
```
