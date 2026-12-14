import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // echarts 子路径只在懒加载的 MapPage 中引用，显式 include 确保启动时即
    // 预打包；否则首次进入地图页才触发增量预打包、browserHash 变更，已加载
    // 模块拿到旧 ?v= 而请求 504。
    include: ['echarts/core', 'echarts/charts', 'echarts/components', 'echarts/renderers'],
  },
  build: {
    // 地图页 chunk 主体是按需引入后的 ECharts 核心（约 520KB，gzip 约 175KB），
    // 已懒加载、只在进入 /map 时下载，放宽告警阈值避免噪音
    chunkSizeWarningLimit: 600,
  },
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
