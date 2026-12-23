import { describe, expect, it } from 'vitest'
import { mergeActivities, parseBackup } from './backup'
import { makeActivity } from '../test/factories'

const json = (v: unknown) => JSON.stringify(v)

describe('parseBackup', () => {
  it('accepts an exported array and the { activities } wrapper', () => {
    const a = makeActivity()
    expect(parseBackup(json([a])).activities).toEqual([a])
    expect(parseBackup(json({ activities: [a] })).activities).toEqual([a])
  })

  it('reads custom types when present; null when the backup has none', () => {
    expect(parseBackup(json([makeActivity()])).types).toBeNull()
    const parsed = parseBackup(json({ activities: [makeActivity({ type: 'c-1' })], types: [{ id: 'c-1', label: '演唱会', icon: '🎤', color: '#e6a23c' }, { id: 'x' }] }))
    expect(parsed.activities[0].type).toBe('c-1')
    expect(parsed.types?.map((t) => t.label)).toEqual(['演唱会'])
  })

  it('reads the wishlist when present; null when the backup has none', () => {
    const a = makeActivity()
    expect(parseBackup(json([a])).wishes).toBeNull()
    expect(parseBackup(json({ activities: [a] })).wishes).toBeNull()
    const w = { id: 'w1', title: '想去', type: 'exhibition', latitude: 1, createdAt: 5 }
    const parsed = parseBackup(json({ activities: [], wishes: [w, { id: 'bad' }, { ...w }] }))
    expect(parsed.activities).toEqual([])
    expect(parsed.wishes).toEqual([
      {
        id: 'w1', title: '想去', type: 'exhibition', locationName: '', address: '',
        latitude: null, longitude: null, province: null, city: null, note: '', deadline: null, createdAt: 5, updatedAt: 5,
      },
    ])
  })

  it('rejects invalid JSON and wrong shapes with readable errors', () => {
    expect(() => parseBackup('{')).toThrow('不是有效的 JSON')
    expect(() => parseBackup(json({ foo: 1 }))).toThrow('文件格式不正确')
    expect(() => parseBackup(json('text'))).toThrow('文件格式不正确')
  })

  it('keeps the type fields of the record type only', () => {
    const show = makeActivity({ type: 'performance' })
    const raw = { ...show, details: { performance: { genre: 'musical', cast: ['甲'], seat: '' }, escape_room: { cleared: true } } }
    const old = { ...show, id: 'old' } as Record<string, unknown>
    delete old.details // 旧版本导出的备份没有这一项
    const { activities } = parseBackup(json([raw, old]))
    expect(activities[0].details).toEqual({ performance: { genre: 'musical', cast: ['甲'], seat: '' } })
    expect(activities[1].details).toEqual({})
  })

  it('skips records missing required fields or with unknown type', () => {
    const ok = makeActivity()
    const { activities, skipped } = parseBackup(
      json([ok, { ...ok, id: 'x1', type: 'unknown' }, { ...ok, id: '' }, { ...ok, id: 'x2', startTime: 'yesterday' }, null, 42]),
    )
    expect(activities.map((a) => a.id)).toEqual([ok.id])
    expect(skipped).toBe(5)
  })

  it('keeps only the first record for duplicate ids', () => {
    const a = makeActivity({ title: 'first' })
    const { activities, skipped } = parseBackup(json([a, { ...a, title: 'second' }]))
    expect(activities).toHaveLength(1)
    expect(activities[0].title).toBe('first')
    expect(skipped).toBe(1)
  })

  it('ignores demo records without counting them as invalid', () => {
    const { activities, skipped } = parseBackup(json([makeActivity({ id: 'mock-001' }), makeActivity()]))
    expect(activities).toHaveLength(1)
    expect(skipped).toBe(0)
  })

  it('normalizes optional fields from older or hand-edited exports', () => {
    const [a] = parseBackup(
      json([
        {
          id: 'n1',
          title: '旧记录',
          type: 'other',
          startTime: 1000,
          latitude: 31.2, // 缺少 longitude：坐标必须成对
          rating: 9,
          photos: ['data:image/jpeg;base64,xx', 123],
          province: '',
        },
      ]),
    ).activities
    expect(a).toMatchObject({
      locationName: '',
      address: '',
      latitude: null,
      longitude: null,
      province: null,
      city: null,
      rating: 5,
      cost: null, // 旧版导出没有花费
      companions: [],
      tags: [],
      note: '',
      photos: ['data:image/jpeg;base64,xx'],
      createdAt: 1000, // 缺省时回落到 startTime
      updatedAt: 1000, // 缺省时回落到 createdAt
    })
  })

  it('keeps valid cost (0 = free) and drops invalid values', () => {
    const base = makeActivity()
    const parse = (cost: unknown) => parseBackup(json([{ ...base, cost }])).activities[0].cost
    expect(parse(128)).toBe(128)
    expect(parse(0)).toBe(0)
    expect(parse(9.999)).toBe(10)
    expect(parse(-5)).toBeNull()
    expect(parse('128')).toBeNull()
  })

  it('normalizes companions and tags', () => {
    const base = makeActivity()
    const [a] = parseBackup(json([{ ...base, companions: [' 小明 ', '小明', 3], tags: ['#二刷', ''] }])).activities
    expect(a.companions).toEqual(['小明'])
    expect(a.tags).toEqual(['二刷'])
  })

  it('rounds and clamps rating into 0-5', () => {
    const base = makeActivity()
    const parse = (rating: unknown) => parseBackup(json([{ ...base, rating }])).activities[0].rating
    expect(parse(-3)).toBe(0)
    expect(parse(3.6)).toBe(4)
    expect(parse('5')).toBe(0)
  })
})

describe('mergeActivities', () => {
  it('adds new ids and replaces existing ones only when incoming is newer', () => {
    const kept = makeActivity({ updatedAt: 200, title: 'local newer' })
    const replaced = makeActivity({ updatedAt: 100, title: 'local older' })
    const untouched = makeActivity()
    const added = makeActivity()

    const result = mergeActivities(
      [kept, replaced, untouched],
      [
        { ...kept, updatedAt: 150, title: 'backup older' },
        { ...replaced, updatedAt: 300, title: 'backup newer' },
        added,
      ],
    )

    expect(result.added).toBe(1)
    expect(result.updated).toBe(1)
    expect(result.changed.map((a) => a.title)).toEqual([added.title, 'backup newer'])
    const byId = new Map(result.activities.map((a) => [a.id, a.title]))
    expect(byId.get(kept.id)).toBe('local newer')
    expect(byId.get(replaced.id)).toBe('backup newer')
    expect(byId.get(untouched.id)).toBe(untouched.title)
    expect(result.activities).toHaveLength(4)
  })

  it('treats equal updatedAt as unchanged', () => {
    const a = makeActivity({ updatedAt: 100 })
    const result = mergeActivities([a], [{ ...a, title: 'same time' }])
    expect(result).toMatchObject({ added: 0, updated: 0, changed: [] })
    expect(result.activities[0].title).toBe(a.title)
  })
})
