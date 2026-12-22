/**
 * 颜色对比度（WCAG 2.x）：保证类型色块等彩色文字在浅色 / 深色模式下都清晰可读。
 * 只处理 #rgb / #rrggbb / #rrggbbaa。
 */

type Rgb = [number, number, number]

/** WCAG AA：正文至少 4.5:1；留一点余量，避免页面底色略有差异时掉到线下 */
export const MIN_TEXT_CONTRAST = 4.6

/** 卡片底色（与 index.css 的 --jiyi-card 一致） */
export const LIGHT_SURFACE = '#ffffff'
export const DARK_SURFACE = '#1a1a1a'

export function parseColor(hex: string): { rgb: Rgb; alpha: number } {
  let h = hex.trim().replace(/^#/, '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) throw new Error(`无法解析颜色：${hex}`)
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
  return { rgb: [n(0), n(2), n(4)], alpha: h.length === 8 ? n(6) / 255 : 1 }
}

export const toHex = (rgb: Rgb) =>
  '#' + rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')

/** 相对亮度 */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** 对比度（两个不透明颜色） */
export function contrastRatio(a: string | Rgb, b: string | Rgb): number {
  const la = luminance(typeof a === 'string' ? parseColor(a).rgb : a)
  const lb = luminance(typeof b === 'string' ? parseColor(b).rgb : b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** 半透明颜色叠在不透明底色上的实际颜色 */
export function flatten(color: string, surface: string): Rgb {
  const { rgb, alpha } = parseColor(color)
  const base = parseColor(surface).rgb
  return rgb.map((c, i) => c * alpha + base[i] * (1 - alpha)) as Rgb
}

const mix = (a: Rgb, b: Rgb, t: number) => a.map((c, i) => c + (b[i] - c) * t) as Rgb

/**
 * 在给定底色（可半透明，叠在 surface 上）上可读的文字颜色：
 * 保持色相，逐步向黑（浅色底）或白（深色底）靠拢，直到对比度达标。
 */
export function readableInk(color: string, bg: string, surface: string, min = MIN_TEXT_CONTRAST): string {
  const back = flatten(bg, surface)
  const base = parseColor(color).rgb
  const target: Rgb = luminance(back) > 0.18 ? [0, 0, 0] : [255, 255, 255]
  for (let t = 0; t <= 1; t += 0.02) {
    const ink = mix(base, target, t)
    if (contrastRatio(ink, back) >= min) return toHex(ink)
  }
  return toHex(target)
}

const inkCache = new Map<string, { light: string; dark: string }>()

/** 某个类型色在浅色、深色模式下的文字颜色（结果缓存） */
export function typeInks(color: string, bg: string): { light: string; dark: string } {
  const key = `${color}|${bg}`
  let v = inkCache.get(key)
  if (!v) {
    try {
      v = { light: readableInk(color, bg, LIGHT_SURFACE), dark: readableInk(color, bg, DARK_SURFACE) }
    } catch {
      v = { light: color, dark: color }
    }
    inkCache.set(key, v)
  }
  return v
}
