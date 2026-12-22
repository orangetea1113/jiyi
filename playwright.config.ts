import { defineConfig, devices } from '@playwright/test'

/**
 * 端到端测试（npm run e2e）
 *
 * - 先生产构建再用 vite preview 起服务（与线上一致：懒加载页面、PWA 注入的 manifest 等）
 * - 手机视口（Pixel 7）；本地用已安装的 Chrome，CI 里用 Playwright 自带的 Chromium（npx playwright install chromium）
 * - 每个测试是全新的浏览器上下文：IndexedDB / localStorage 都是空的，首次打开会写入示例数据
 * - 屏蔽 Service Worker：避免缓存干扰测试（PWA 更新流程不在这里测）
 */
const PORT = 4183
const isCI = Boolean(process.env.CI)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    ...devices['Pixel 7'],
    // 本地默认用系统 Chrome，免下载；设 E2E_BUNDLED=1 或在 CI 中改用 Playwright 自带的 Chromium
    ...(isCI || process.env.E2E_BUNDLED ? {} : { channel: 'chrome' }),
    baseURL: `http://localhost:${PORT}`,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    colorScheme: 'light',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    // 只做 vite build（类型检查由 npm run build / CI 负责），并且不读取高德 Key：地点为手动输入，测试不依赖外部服务
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 180_000,
    env: { VITE_AMAP_KEY: '', VITE_AMAP_PROXY: '' },
  },
})
