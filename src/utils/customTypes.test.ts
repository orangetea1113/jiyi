import { describe, expect, it } from 'vitest'
import { BUILTIN_TYPES } from '../constants/activityTypes'
import { firstGrapheme, MAX_CUSTOM_TYPES, normalizeTypeLabel, toCustomType, toCustomTypes, typeLabelError } from './customTypes'

describe('名称', () => {
  it('去空白、截断到 6 个字', () => {
    expect(normalizeTypeLabel('  演 唱 会 ')).toBe('演 唱 会')
    expect(normalizeTypeLabel('一二三四五六七')).toBe('一二三四五六')
  })

  it('不能为空、不能与其它类型重名（不区分大小写 / 全角），编辑时可以保留原名', () => {
    const types = [...BUILTIN_TYPES, { value: 'c-1' as const, label: 'KTV', icon: '🎤', color: '#000000', bg: '' }]
    expect(typeLabelError(' ', types)).toBe('请填写类型名称')
    expect(typeLabelError('展览', types)).toBe('已有「展览」类型')
    expect(typeLabelError('ｋｔｖ', types)).toBe('已有「KTV」类型')
    expect(typeLabelError('KTV', types, 'c-1')).toBeNull()
    expect(typeLabelError('桌游', types)).toBeNull()
  })
})

describe('图标', () => {
  it('只取第一个字符（组合 emoji 视为一个）', () => {
    expect(firstGrapheme('🎤🎬')).toBe('🎤')
    expect(firstGrapheme('👨‍👩‍👧 家庭')).toBe('👨‍👩‍👧')
    expect(firstGrapheme('  ')).toBe('')
  })
})

describe('规整外部数据', () => {
  it('校验 id 与名称，图标、颜色缺失时补默认值', () => {
    expect(toCustomType({ id: 'c-1', label: '演唱会', icon: '🎤🎤', color: '#ABCDEF', createdAt: 5 })).toEqual({
      id: 'c-1', label: '演唱会', icon: '🎤', color: '#abcdef', createdAt: 5, updatedAt: 5,
    })
    expect(toCustomType({ id: 'c-1', label: '演唱会', color: 'red' })).toMatchObject({ icon: '🏷️', color: '#e6a23c' })
    expect(toCustomType({ id: 'exhibition', label: 'x' })).toBeNull()
    expect(toCustomType({ id: 'c-1', label: ' ' })).toBeNull()
  })

  it('一组：去重、按创建时间排序、限制个数', () => {
    const list = toCustomTypes([
      { id: 'c-b', label: 'B', createdAt: 2 },
      { id: 'c-a', label: 'A', createdAt: 1 },
      { id: 'c-a', label: 'A2', createdAt: 3 },
      'bad',
    ])
    expect(list.map((t) => t.id)).toEqual(['c-a', 'c-b'])
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `c-${i}`, label: `t${i}`, createdAt: i }))
    expect(toCustomTypes(many)).toHaveLength(MAX_CUSTOM_TYPES)
  })
})
