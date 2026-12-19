import { describe, expect, it, vi } from 'vitest'
import {
  getThemeState,
  loadThemePreference,
  resolveTheme,
  setThemePreference,
  subscribeTheme,
  THEME_STORAGE_KEY,
} from './theme'

describe('外观偏好', () => {
  it('默认跟随系统；无效值也按跟随系统处理', () => {
    expect(loadThemePreference()).toBe('system')
    localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    expect(loadThemePreference()).toBe('system')
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    expect(loadThemePreference()).toBe('dark')
  })

  it('跟随系统时取系统深浅色，手动选择时忽略系统', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('修改后保存、更新快照并通知订阅者；跟随系统时不占存储', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeTheme(listener)

    setThemePreference('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(getThemeState()).toEqual({ preference: 'dark', resolved: 'dark' })
    expect(listener).toHaveBeenCalledTimes(1)

    // 没有变化时不重复通知；快照保持同一对象（useSyncExternalStore 要求）
    const before = getThemeState()
    setThemePreference('dark')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getThemeState()).toBe(before)

    setThemePreference('system')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    // 测试环境没有 matchMedia，按浅色处理
    expect(getThemeState()).toEqual({ preference: 'system', resolved: 'light' })
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    setThemePreference('light')
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
