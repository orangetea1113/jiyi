import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import {
  costToInput,
  formatAmount,
  formatCost,
  MAX_COST,
  normalizeCost,
  parseCostInput,
  sanitizeCostInput,
  summarizeCost,
} from './cost'

describe('花费输入', () => {
  it('过滤非法字符：只保留数字和一个小数点，小数最多两位', () => {
    expect(sanitizeCostInput('¥12a8')).toBe('128')
    expect(sanitizeCostInput('12.3.4')).toBe('12.34')
    expect(sanitizeCostInput('9.999')).toBe('9.99')
    expect(sanitizeCostInput('0099')).toBe('99')
    expect(sanitizeCostInput('0.5')).toBe('0.5')
    expect(sanitizeCostInput('0')).toBe('0')
    expect(sanitizeCostInput('.')).toBe('.')
    expect(sanitizeCostInput('123456789012.5')).toBe('1234567.5')
  })

  it('解析：空白为未填写，0 为免费', () => {
    expect(parseCostInput('')).toBeNull()
    expect(parseCostInput(' ')).toBeNull()
    expect(parseCostInput('.')).toBeNull()
    expect(parseCostInput('0')).toBe(0)
    expect(parseCostInput('12.')).toBe(12)
    expect(parseCostInput('.5')).toBe(0.5)
    expect(parseCostInput('99.90')).toBe(99.9)
  })

  it('输入框文本与花费互转', () => {
    expect(costToInput(null)).toBe('')
    expect(costToInput(0)).toBe('0')
    expect(costToInput(99.5)).toBe('99.5')
  })
})

describe('规整外部数据', () => {
  it('非负数字保留两位小数，其余为 null', () => {
    expect(normalizeCost(12.345)).toBe(12.35)
    expect(normalizeCost(0)).toBe(0)
    expect(normalizeCost(-1)).toBeNull()
    expect(normalizeCost('12')).toBeNull()
    expect(normalizeCost(Number.NaN)).toBeNull()
    expect(normalizeCost(undefined)).toBeNull()
    expect(normalizeCost(1e12)).toBe(MAX_COST)
  })
})

describe('展示', () => {
  it('单条花费：0 显示免费，千分位，最多两位小数', () => {
    expect(formatCost(0)).toBe('免费')
    expect(formatCost(128)).toBe('¥128')
    expect(formatCost(1280)).toBe('¥1,280')
    expect(formatCost(99.5)).toBe('¥99.5')
  })

  it('金额汇总：100 元以上取整', () => {
    expect(formatAmount(0)).toBe('¥0')
    expect(formatAmount(33.33)).toBe('¥33.33')
    expect(formatAmount(1280.6)).toBe('¥1,281')
  })
})

describe('花费统计', () => {
  it('未填写的记录不计入；免费计入场次与平均值', () => {
    const s = summarizeCost([
      makeActivity({ cost: 100 }),
      makeActivity({ cost: 0 }),
      makeActivity({ cost: null }),
      makeActivity({ cost: 50 }),
    ])
    expect(s.count).toBe(3)
    expect(s.total).toBe(150)
    expect(s.average).toBe(50)
  })

  it('在「分」上求和，没有浮点误差', () => {
    const s = summarizeCost([makeActivity({ cost: 0.1 }), makeActivity({ cost: 0.2 })])
    expect(s.total).toBe(0.3)
  })

  it('最贵的一场：并列取较新的；只有免费记录时为 null', () => {
    const older = makeActivity({ cost: 300, startTime: 1 })
    const newer = makeActivity({ cost: 300, startTime: 2 })
    expect(summarizeCost([older, newer, makeActivity({ cost: 100 })]).max).toBe(newer)
    expect(summarizeCost([makeActivity({ cost: 0 })]).max).toBeNull()
  })

  it('按类型汇总，总额从多到少', () => {
    const s = summarizeCost([
      makeActivity({ type: 'exhibition', cost: 50 }),
      makeActivity({ type: 'performance', cost: 680 }),
      makeActivity({ type: 'exhibition', cost: 30 }),
      makeActivity({ type: 'escape_room', cost: null }),
    ])
    expect(s.types.map((t) => [t.value, t.total, t.count])).toEqual([
      ['performance', 680, 1],
      ['exhibition', 80, 2],
    ])
  })

  it('没有任何花费记录', () => {
    expect(summarizeCost([makeActivity()])).toEqual({ count: 0, total: 0, average: 0, max: null, types: [] })
  })
})
