import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  DARK_SURFACE,
  flatten,
  LIGHT_SURFACE,
  MIN_TEXT_CONTRAST,
  parseColor,
  readableInk,
  typeInks,
} from './contrast'
import { BUILTIN_TYPES } from '../constants/activityTypes'
import { TYPE_COLORS } from './customTypes'

describe('颜色工具', () => {
  it('解析 #rgb / #rrggbb / #rrggbbaa', () => {
    expect(parseColor('#fff')).toEqual({ rgb: [255, 255, 255], alpha: 1 })
    expect(parseColor('#1989fa1f').alpha).toBeCloseTo(0x1f / 255)
    expect(() => parseColor('red')).toThrow()
  })

  it('对比度与 WCAG 一致', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1)
    expect(contrastRatio('#969799', '#ffffff')).toBeCloseTo(2.92, 1)
  })

  it('半透明颜色叠加到底色上', () => {
    expect(flatten('#00000080', '#ffffff').map(Math.round)).toEqual([127, 127, 127])
  })

  it('本来就够清楚的颜色不改', () => {
    expect(readableInk('#000000', '#ffffff', LIGHT_SURFACE)).toBe('#000000')
  })
})

describe('类型色块文字', () => {
  const all = [
    ...BUILTIN_TYPES.map((t) => [t.label, t.color, t.bg] as const),
    ...TYPE_COLORS.map((c) => [c, c, `${c}1f`] as const),
  ]

  it.each(all)('%s 在浅色、深色模式下都达到 4.5:1', (_label, color, bg) => {
    const { light, dark } = typeInks(color, bg)
    expect(contrastRatio(light, flatten(bg, LIGHT_SURFACE))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    expect(contrastRatio(dark, flatten(bg, DARK_SURFACE))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
})
