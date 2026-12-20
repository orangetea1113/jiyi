import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import {
  addLabels,
  countLabels,
  hasLabel,
  hasSeparator,
  labelSuggestions,
  MAX_LABEL_LENGTH,
  MAX_LABELS,
  normalizeLabel,
  normalizeLabels,
} from './labels'

describe('规整', () => {
  it('去空白；标签去掉开头的 #；超长截断', () => {
    expect(normalizeLabel('  小  明 ', 'companions')).toBe('小 明')
    expect(normalizeLabel('#二刷', 'tags')).toBe('二刷')
    expect(normalizeLabel('＃ 二刷', 'tags')).toBe('二刷')
    expect(normalizeLabel('#Tom', 'companions')).toBe('#Tom')
    expect(Array.from(normalizeLabel('长'.repeat(30), 'tags'))).toHaveLength(MAX_LABEL_LENGTH)
  })

  it('一组：忽略非字符串与空项，不区分大小写 / 全角去重，限制数量', () => {
    expect(normalizeLabels(['Tom', 'ｔｏｍ', ' ', 3, '小明', 'tom'], 'companions')).toEqual(['Tom', '小明'])
    expect(normalizeLabels('Tom', 'companions')).toEqual([])
    expect(normalizeLabels(undefined, 'tags')).toEqual([])
    const many = Array.from({ length: 20 }, (_, i) => `t${i}`)
    expect(normalizeLabels(many, 'tags')).toHaveLength(MAX_LABELS)
  })
})

describe('输入', () => {
  it('按中英文逗号、顿号、分号拆分追加，空格不拆分', () => {
    expect(addLabels(['小明'], '小红，小刚、Tom Lee;小明', 'companions')).toEqual(['小明', '小红', '小刚', 'Tom Lee'])
    expect(addLabels([], '#约会 #二刷', 'tags')).toEqual(['约会', '二刷'])
  })

  it('检测分隔符', () => {
    expect(hasSeparator('小明，', 'companions')).toBe(true)
    expect(hasSeparator('Tom Lee', 'companions')).toBe(false)
    expect(hasSeparator('约会 ', 'tags')).toBe(true)
  })
})

describe('统计与推荐', () => {
  const list = [
    makeActivity({ companions: ['小明', '小红'], startTime: 1 }),
    makeActivity({ companions: ['小明'], startTime: 3 }),
    makeActivity({ companions: ['tom'], startTime: 2 }),
    makeActivity({ companions: ['Tom'], startTime: 4 }),
  ]

  it('按次数排序，同数取最近使用；大小写合并，名称取最近的写法', () => {
    expect(countLabels(list, 'companions').map((s) => [s.name, s.count])).toEqual([
      ['Tom', 2],
      ['小明', 2],
      ['小红', 1],
    ])
  })

  it('推荐排除已选中的项', () => {
    expect(labelSuggestions(list, 'companions', ['TOM'])).toEqual(['小明', '小红'])
    expect(labelSuggestions(list, 'companions', [], 1)).toEqual(['Tom'])
  })

  it('筛选匹配不区分大小写', () => {
    expect(hasLabel(list[2], 'companions', 'TOM')).toBe(true)
    expect(hasLabel(list[2], 'companions', '小明')).toBe(false)
  })
})
