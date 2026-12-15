import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
