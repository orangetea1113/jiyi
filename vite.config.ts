import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // react-vant 走预打包：它是“ESM 混合 CJS”包，内部依赖 prop-types /
    // react-transition-group / rc-field-form 等 CommonJS 模块。预打包时 esbuild
    // 会把整棵依赖树打进一个 chunk，自动补全 CJS default 互操作。
    //
    // @react-vant/icons 必须**排除**在预打包之外：esbuild 把它和 react-vant
    // 拆成两个 chunk 时，named re-export (export { default as ArrowLeft })
    // 的符号链接会断裂，导致 react-vant.js 内部引用未定义的 ArrowLeft_default
    // → NavBar 渲染崩溃。排除后，react-vant.js 保留对 @react-vant/icons 的
    // 外部 ESM import，浏览器直接请求其原生模块，符号完整。
    //
    // echarts 子路径只在懒加载的 MapPage 中引用，显式 include 确保启动时即
    // 预打包；否则首次进入地图页才触发增量预打包、browserHash 变更，已加载
    // 模块拿到旧 ?v= 而请求 504。
    include: [
      'react-vant',
      'echarts/core',
      'echarts/charts',
      'echarts/components',
      'echarts/renderers',
    ],
    exclude: ['@react-vant/icons'],
  },
  build: {
    // 地图页 chunk 主体是按需引入后的 ECharts 核心（约 520KB，gzip 约 175KB），
    // 已懒加载、只在进入 /map 时下载，放宽告警阈值避免噪音
    chunkSizeWarningLimit: 600,
  },
})
