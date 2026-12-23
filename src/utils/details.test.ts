import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import type { EscapeRoomDetails, PerformanceDetails, ScriptKillDetails } from '../types'
import {
  detailCsvCells,
  detailRows,
  detailSummary,
  DETAIL_CSV_HEADER,
  normalizeDetails,
  normalizeHours,
  normalizeMinutes,
  parseNumberInput,
  posterDetailLines,
  repeatDetails,
  sanitizeHoursInput,
  sanitizeMinutesInput,
  scriptResultText,
} from './details'
import { countLabels, hasLabel } from './labels'

const show: PerformanceDetails = { genre: 'musical', cast: ['甲', '乙'], seat: '一楼 5 排' }
const room: EscapeRoomDetails = { cleared: true, minutes: 58, scare: 'medium' }
const script: ScriptKillDetails = { genre: 'mystery', role: '管家', murderer: true, won: false, hours: 4.5, dm: '小王' }

describe('normalizeDetails', () => {
  it('keeps only the group for the record type', () => {
    const raw = { performance: show, escape_room: room }
    expect(normalizeDetails(raw, 'performance')).toEqual({ performance: { ...show, cast: ['甲', '乙'] } })
    expect(normalizeDetails(raw, 'escape_room')).toEqual({ escape_room: room })
  })

  it('has no fields for sightseeing, 其他 and custom types', () => {
    const raw = { performance: show }
    expect(normalizeDetails(raw, 'sightseeing')).toEqual({})
    expect(normalizeDetails(raw, 'other')).toEqual({})
    expect(normalizeDetails(raw, 'c-abc')).toEqual({})
  })

  it('drops a group with nothing filled in', () => {
    expect(normalizeDetails({ performance: { genre: null, cast: [], seat: '  ' } }, 'performance')).toEqual({})
    expect(normalizeDetails({ script_kill: { murderer: false, role: '' } }, 'script_kill')).toEqual({})
    expect(normalizeDetails({ exhibition: { artists: [] } }, 'exhibition')).toEqual({})
  })

  it('cleans up invalid values from backups instead of rejecting the record', () => {
    const d = normalizeDetails(
      {
        script_kill: { genre: 'romance', role: '  老  管家 ', murderer: 'yes', won: 1, hours: 4.56, dm: 42 },
      },
      'script_kill',
    )
    expect(d).toEqual({
      script_kill: { genre: null, role: '老 管家', murderer: false, won: null, hours: 4.6, dm: '' },
    })
    expect(normalizeDetails('oops', 'performance')).toEqual({})
    expect(normalizeDetails({ performance: [] }, 'performance')).toEqual({})
  })

  it('dedupes and trims names like 同行人', () => {
    const d = normalizeDetails({ performance: { cast: [' 甲 ', '甲', 'Ａ', 'a', 3] } }, 'performance')
    expect(d.performance?.cast).toEqual(['甲', 'Ａ'])
  })
})

describe('numbers', () => {
  it('minutes are whole numbers from 1 to 999', () => {
    expect(normalizeMinutes(58.4)).toBe(58)
    expect(normalizeMinutes(0)).toBeNull()
    expect(normalizeMinutes(1000)).toBeNull()
    expect(normalizeMinutes('58')).toBeNull()
  })

  it('hours keep one decimal, up to 24', () => {
    expect(normalizeHours(3.25)).toBe(3.3)
    expect(normalizeHours(0)).toBeNull()
    expect(normalizeHours(25)).toBeNull()
  })

  it('sanitizes what is typed', () => {
    expect(sanitizeMinutesInput('5a8 分钟1')).toBe('581')
    expect(sanitizeHoursInput('3.5')).toBe('3.5')
    expect(sanitizeHoursInput('3.55')).toBe('3.5')
    expect(sanitizeHoursInput('123')).toBe('12')
    expect(sanitizeHoursInput('3.')).toBe('3.')
    expect(parseNumberInput('3.')).toBe(3)
    expect(parseNumberInput('')).toBeNull()
  })
})

describe('repeatDetails', () => {
  it('keeps what describes the activity, not how this time went', () => {
    expect(repeatDetails(makeActivity({ type: 'performance', details: { performance: { ...show, cast: ['甲'] } } }))).toEqual({
      performance: { genre: 'musical', cast: [], seat: '' },
    })
    expect(repeatDetails(makeActivity({ type: 'escape_room', details: { escape_room: room } }))).toEqual({
      escape_room: { cleared: null, minutes: null, scare: 'medium' },
    })
    expect(repeatDetails(makeActivity({ type: 'script_kill', details: { script_kill: script } }))).toEqual({
      script_kill: { genre: 'mystery', role: '', murderer: false, won: null, hours: null, dm: '' },
    })
    expect(repeatDetails(makeActivity({ details: { exhibition: { artists: ['莫奈'] } } }))).toEqual({
      exhibition: { artists: ['莫奈'] },
    })
    expect(repeatDetails(makeActivity({ type: 'escape_room', details: { escape_room: { ...room, scare: null } } }))).toEqual({})
  })
})

describe('display', () => {
  it('words the script kill result by whether I was the murderer', () => {
    expect(scriptResultText({ ...script, murderer: true, won: true })).toBe('藏住了')
    expect(scriptResultText({ ...script, murderer: true, won: false })).toBe('被找出')
    expect(scriptResultText({ ...script, murderer: false, won: true })).toBe('盘对了')
    expect(scriptResultText({ ...script, murderer: false, won: false })).toBe('没盘对')
    expect(scriptResultText({ ...script, won: null })).toBe('')
  })

  it('summarizes each type on one line', () => {
    expect(detailSummary(makeActivity({ details: { performance: show } }))).toBe('音乐剧 · 甲、乙 · 一楼 5 排')
    expect(detailSummary(makeActivity({ details: { escape_room: room } }))).toBe('通关 · 58 分钟 · 中恐')
    expect(detailSummary(makeActivity({ details: { script_kill: script } }))).toBe('推理本 · 管家 · 凶手 · 被找出')
    expect(detailSummary(makeActivity({ details: { exhibition: { artists: ['A', 'B', 'C', 'D'] } } }))).toBe('A、B、C')
    expect(detailSummary(makeActivity())).toBe('')
  })

  it('lists detail rows; names link to related records', () => {
    const rows = detailRows(makeActivity({ details: { performance: show } }))
    expect(rows.map((r) => r.label)).toEqual(['演出种类', '卡司', '座位'])
    expect(rows[1].names).toEqual({ field: 'cast', list: ['甲', '乙'] })
    const sk = detailRows(makeActivity({ details: { script_kill: script } }))
    expect(sk.map((r) => `${r.label}:${r.text}`)).toEqual([
      '本子类型:推理本',
      '我的角色:管家 · 凶手',
      '结果:被找出',
      '时长:4.5 小时',
      'DM:小王',
    ])
    expect(detailRows(makeActivity({ details: { escape_room: { cleared: false, minutes: null, scare: null } } }))).toEqual([
      { icon: '🔒', label: '结果', text: '未通关' },
    ])
  })

  it('adds poster lines without repeating the genre', () => {
    expect(posterDetailLines(makeActivity({ details: { script_kill: script } }))).toEqual(['🎭  管家 · 凶手 · 被找出'])
    expect(posterDetailLines(makeActivity({ details: { escape_room: room } }))).toEqual(['🔓  通关 · 58 分钟 · 中恐'])
  })
})

describe('CSV cells', () => {
  it('fills the columns of the record type and leaves the rest empty', () => {
    const cells = detailCsvCells(makeActivity({ details: { escape_room: room } }))
    expect(cells).toHaveLength(DETAIL_CSV_HEADER.length)
    const byHeader = Object.fromEntries(DETAIL_CSV_HEADER.map((h, i) => [h, cells[i]]))
    expect(byHeader).toMatchObject({ 密室结果: '通关', '密室用时（分钟）': 58, 恐怖程度: '中恐', 卡司: '', 是否凶手: '' })
  })
})

describe('cast and artists as labels', () => {
  it('filters and counts like 同行人', () => {
    const a = makeActivity({ details: { performance: { ...show, cast: ['郑云龙'] } } })
    const b = makeActivity({ details: { performance: { ...show, cast: ['郑云龙', '阿云嘎'] } } })
    expect(hasLabel(a, 'cast', '郑云龙')).toBe(true)
    expect(hasLabel(a, 'artists', '郑云龙')).toBe(false)
    expect(countLabels([a, b], 'cast').map((s) => [s.name, s.count])).toEqual([
      ['郑云龙', 2],
      ['阿云嘎', 1],
    ])
  })
})
