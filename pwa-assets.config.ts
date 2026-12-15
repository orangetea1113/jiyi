import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

/**
 * PWA 图标生成配置：npm run icons 从 public/favicon.svg 生成主屏幕图标（输出到 public/）。
 * favicon.svg 本身是红底圆角方块；maskable / Apple 图标会被系统裁成圆形或圆角，
 * 所以在四周留白并用同样的红色填满，避免裁掉图案或露出白边。
 * maskable 的图案需落在中心 80% 直径的安全圆内，留白不要再调小。
 */
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.2, resizeOptions: { background: '#ee0a24' } },
    apple: { ...minimal2023Preset.apple, padding: 0.15, resizeOptions: { background: '#ee0a24' } },
  },
  images: ['public/favicon.svg'],
})
