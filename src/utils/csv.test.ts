import { afterEach, describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { setCustomTypes } from '../constants/activityTypes'
import { activitiesToCsv, activityRow, CSV_HEADER, csvCell, csvFileName, toCsv } from './csv'

afterEach(() => setCustomTypes([]))

describe('字段转义', () => {
  it('含逗号、引号、换行时加引号，引号写成两个', () => {
    expect(csvCell('普通')).toBe('普通')
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('他说"好"')).toBe('"他说""好"""')
    expect(csvCell('第一行\n第二行')).toBe('"第一行\n第二行"')
  })

  it('空值为空字段，数字原样', () => {
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
    expect(csvCell(0)).toBe('0')
    expect(csvCell(99.5)).toBe('99.5')
  })

  it('以 = + - @ 开头的文本前加单引号，防止被当成公式', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+86')).toBe("'+86")
    expect(csvCell('-1')).toBe("'-1")
    expect(csvCell('@me')).toBe("'@me")
    expect(csvCell(-1)).toBe('-1') // 数字不处理
  })

  it('整表：BOM 开头、CRLF 换行', () => {
    expect(toCsv([['a', 'b'], [1, null]])).toBe('﻿a,b\r\n1,\r\n')
  })
})

describe('记录 → 表格', () => {
  it('一行包含日期、时间、类型名称与各字段；未评分、无照片留空', () => {
    setCustomTypes([{ id: 'c-1', label: '演唱会', icon: '🎤', color: '#e6a23c', createdAt: 1, updatedAt: 1 }])
    const a = makeActivity({
      title: '跨年演唱会',
      type: 'c-1',
      startTime: new Date(2026, 11, 31, 20, 5).getTime(),
      rating: 0,
      cost: 380,
      companions: ['小林', '阿杰'],
      tags: ['跨年'],
      note: '',
      photos: [],
    })
    const row = activityRow(a)
    expect(row).toHaveLength(CSV_HEADER.length)
    expect(row.slice(0, 4)).toEqual(['2026-12-31', '20:05', '跨年演唱会', '演唱会'])
    expect(row[CSV_HEADER.indexOf('评分')]).toBeNull()
    expect(row[CSV_HEADER.indexOf('花费（元）')]).toBe(380)
    expect(row[CSV_HEADER.indexOf('同行人')]).toBe('小林、阿杰')
    expect(row[CSV_HEADER.indexOf('照片数')]).toBeNull()
  })

  it('按活动时间从早到晚排列，首行为表头', () => {
    const csv = activitiesToCsv([
      makeActivity({ title: '后', startTime: 2_000_000_000_000 }),
      makeActivity({ title: '前', startTime: 1_000_000_000_000 }),
    ])
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe(CSV_HEADER.join(','))
    expect(lines[1]).toContain(',前,')
    expect(lines[2]).toContain(',后,')
  })

  it('文件名', () => {
    const now = new Date(2026, 11, 20)
    expect(csvFileName(null, now)).toBe('ji-yi-records-2026-12-20.csv')
    expect(csvFileName(2025, now)).toBe('ji-yi-2025-records-2026-12-20.csv')
  })
})
