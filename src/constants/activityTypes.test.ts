import { afterEach, describe, expect, it } from 'vitest'
import type { CustomType } from '../types'
import { getActivityTypes, getTypeConfig, isActivityType, resolveType, setCustomTypes } from './activityTypes'

const concert: CustomType = { id: 'c-1', label: '演唱会', icon: '🎤', color: '#e6a23c', createdAt: 1, updatedAt: 1 }

afterEach(() => setCustomTypes([]))

describe('类型注册表', () => {
  it('校验：内置类型与格式正确的自定义 id', () => {
    expect(isActivityType('exhibition')).toBe(true)
    expect(isActivityType('c-abc-123')).toBe(true)
    expect(isActivityType('c-')).toBe(false)
    expect(isActivityType('c-<script>')).toBe(false)
    expect(isActivityType('concert')).toBe(false)
    expect(isActivityType(1)).toBe(false)
  })

  it('自定义类型排在内置类型之后、「其他」之前', () => {
    setCustomTypes([concert])
    const values = getActivityTypes().map((t) => t.value)
    expect(values.at(-2)).toBe('c-1')
    expect(values.at(-1)).toBe('other')
    expect(getTypeConfig('c-1')).toMatchObject({ label: '演唱会', icon: '🎤', bg: '#e6a23c1f', custom: true })
  })

  it('不存在的类型显示、统计为「其他」', () => {
    expect(getTypeConfig('c-gone').value).toBe('other')
    expect(resolveType('c-gone')).toBe('other')
    setCustomTypes([concert])
    expect(resolveType('c-1')).toBe('c-1')
  })

  it('类型不变时列表引用不变', () => {
    expect(getActivityTypes()).toBe(getActivityTypes())
  })
})
