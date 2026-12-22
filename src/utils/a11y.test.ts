import { describe, expect, it, vi } from 'vitest'
import type { KeyboardEvent } from 'react'
import { pressable } from './a11y'

const key = (k: string, self = true) => {
  const el = {}
  return {
    key: k,
    target: el,
    currentTarget: self ? el : {},
    preventDefault: vi.fn(),
  } as unknown as KeyboardEvent<HTMLElement>
}

describe('pressable', () => {
  it('补上按钮语义并可聚焦', () => {
    const p = pressable(() => {})
    expect(p.role).toBe('button')
    expect(p.tabIndex).toBe(0)
  })

  it('点击、回车、空格都会触发', () => {
    const fn = vi.fn()
    const p = pressable(fn)
    p.onClick()
    const enter = key('Enter')
    p.onKeyDown(enter)
    p.onKeyDown(key(' '))
    expect(fn).toHaveBeenCalledTimes(3)
    expect(enter.preventDefault).toHaveBeenCalled()
  })

  it('其他按键、来自子元素的按键不触发', () => {
    const fn = vi.fn()
    const p = pressable(fn)
    p.onKeyDown(key('a'))
    p.onKeyDown(key('Enter', false))
    expect(fn).not.toHaveBeenCalled()
  })
})
