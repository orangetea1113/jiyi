import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { loadEnv } from 'vite'
import { execSync } from 'node:child_process'

const THEME_COLOR = '#ee0a24'

/**
 * 版本信息：取最近一次提交的日期（提交者本地时区，不受构建机时区影响）与短 hash。
 * 不在 git 仓库里（如下载的源码包）时版本取构建当天，hash 为空。
 */
function buildInfo() {
  const git = (cmd: string) => execSync(`git ${cmd}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    const version = git('log -1 --format=%cd --date=format:%Y.%m.%d')
    const commit = git('rev-parse --short HEAD')
    const dirty = git('status --porcelain --untracked-files=no') !== ''
    return { version, commit: dirty ? `${commit}-dirty` : commit }
  } catch {
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    return { version: `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`, commit: '' }
  }
}

const BUILD_INFO = buildInfo()

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // 见 src/buildInfo.d.ts
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_INFO.version),
    __APP_COMMIT__: JSON.stringify(BUILD_INFO.commit),
    // 配置了高德代理时，构建时就把 Key 替换为空：Vite 会把 import.meta.env.VITE_* 直接写进产物，
    // 只靠运行时判断（services/amap.ts）挡不住 Key 被打包
    ...(loadEnv(mode, process.cwd(), 'VITE_').VITE_AMAP_PROXY?.trim()
      ? { 'import.meta.env.VITE_AMAP_KEY': JSON.stringify('') }
      : {}),
  },
  plugins: [
    react(),
    VitePWA({
      // 有新版本时由 UpdatePrompt 询问用户再刷新：表单页可能有未保存的输入，不能静默重载
      registerType: 'prompt',
      // 图标由 npm run icons（pwa-assets.config.ts）生成在 public/，已被下方 globPatterns 预缓存，
      // 关闭插件自带的图标追加，避免预缓存清单里重复
      includeManifestIcons: false,
      // id / start_url / scope 不写死：插件默认取 Vite 的 base，
      // 本地是 /，部署到 GitHub Pages（npm run build:pages）时是 /jiyi/
      manifest: {
        name: '迹忆 · 个人活动足迹记录',
        short_name: '迹忆',
        description: '记录看过的展览、演出、密室、剧本杀、景点等线下活动，在地图上点亮足迹',
        lang: 'zh-CN',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: THEME_COLOR,
        background_color: '#f7f8fa',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 预缓存全部构建产物（含懒加载的地图页与 geo/china.topo.json），首次访问后整站可离线使用
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json}'],
        // SPA：任意页面路径离线时都回退到 index.html，由前端路由处理
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // 高德地点搜索是跨域请求，不缓存（离线时搜索不可用，可手动输入地点）
      },
    }),
  ],
  test: {
    // 被测代码都是纯逻辑 / 数据层：Node 环境 + fake-indexeddb，无需模拟 DOM
    environment: 'node',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'proxy/**/*.test.ts'],
    // 每个测试后还原 vi.stubGlobal / vi.stubEnv / vi.spyOn，避免互相影响
    unstubGlobals: true,
    unstubEnvs: true,
    restoreMocks: true,
  },
}))
