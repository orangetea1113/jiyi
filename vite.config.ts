import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const THEME_COLOR = '#ee0a24'

// https://vite.dev/config/
export default defineConfig({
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
    include: ['src/**/*.test.ts'],
    // 每个测试后还原 vi.stubGlobal / vi.stubEnv / vi.spyOn，避免互相影响
    unstubGlobals: true,
    unstubEnvs: true,
    restoreMocks: true,
  },
})
