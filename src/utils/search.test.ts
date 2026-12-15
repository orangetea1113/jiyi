import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { excerpt, locationText, matchActivity, parseKeywords, searchActivities, splitHighlight } from './search'

const titles = (hits: { activity: { title: string } }[]) => hits.map((h) => h.activity.title)

describe('parseKeywords', () => {
  it('splits on any whitespace, lowercases, dedupes and drops empties', () => {
    expect(parseKeywords('  上海  话剧\tKTV ktv ')).toEqual(['上海', '话剧', 'ktv'])
    expect(parseKeywords('   ')).toEqual([])
  })

  it('normalizes full-width characters and full-width spaces', () => {
    expect(parseKeywords('ＫＴＶ　上海')).toEqual(['ktv', '上海'])
  })
})

describe('searchActivities', () => {
  const play = makeActivity({ title: '话剧《雷雨》', type: 'performance', startTime: 3, locationName: '上海大剧院', city: '上海市', province: '上海市', address: '人民大道 300 号' })
  const museum = makeActivity({ title: '青铜器特展', type: 'exhibition', startTime: 2, locationName: '成都博物馆', city: '成都市', province: '四川省', address: '小河街 1 号', note: '和朋友一起看的，三星堆展区人很多' })
  const escape = makeActivity({ title: 'Escape Room 古堡', type: 'escape_room', startTime: 1, locationName: '迷雾山庄', city: '广州市', province: '广东省', address: '' })
  const all = [escape, museum, play]

  it('returns nothing for an empty query', () => {
    expect(searchActivities(all, '  ')).toEqual([])
  })

  it('matches title, location, address, city, province, note and type label', () => {
    expect(titles(searchActivities(all, '雷雨'))).toEqual(['话剧《雷雨》'])
    expect(titles(searchActivities(all, '大剧院'))).toEqual(['话剧《雷雨》'])
    expect(titles(searchActivities(all, '小河街'))).toEqual(['青铜器特展'])
    expect(titles(searchActivities(all, '广州'))).toEqual(['Escape Room 古堡'])
    expect(titles(searchActivities(all, '四川'))).toEqual(['青铜器特展'])
    expect(titles(searchActivities(all, '三星堆'))).toEqual(['青铜器特展'])
    expect(titles(searchActivities(all, '密室'))).toEqual(['Escape Room 古堡'])
  })

  it('is case-insensitive and full-width-insensitive', () => {
    expect(titles(searchActivities(all, 'escape'))).toEqual(['Escape Room 古堡'])
    expect(titles(searchActivities(all, 'ＲＯＯＭ'))).toEqual(['Escape Room 古堡'])
  })

  it('requires every keyword to match (in any field)', () => {
    expect(titles(searchActivities(all, '上海 话剧'))).toEqual(['话剧《雷雨》'])
    expect(searchActivities(all, '上海 三星堆')).toEqual([])
  })

  it('sorts by activity time, newest first', () => {
    expect(titles(searchActivities(all, '号'))).toEqual(['话剧《雷雨》', '青铜器特展'])
  })

  it('applies the optional type filter', () => {
    expect(titles(searchActivities(all, '号', 'exhibition'))).toEqual(['青铜器特展'])
  })
})

describe('matchActivity snippet', () => {
  const a = makeActivity({ title: '青铜器特展', locationName: '成都博物馆', address: '小河街 1 号', city: '成都市', province: '四川省', note: '和朋友一起看的，三星堆展区人很多' })

  it('has no snippet when everything matched in the title or type', () => {
    expect(matchActivity(a, ['青铜'])?.snippet).toBeNull()
    expect(matchActivity(a, ['展览'])?.snippet).toBeNull()
  })

  it('shows the location when a keyword matched there', () => {
    expect(matchActivity(a, ['青铜', '四川'])?.snippet).toEqual({ field: 'location', text: '成都博物馆 · 小河街 1 号 · 成都市 · 四川省' })
  })

  it('shows a note excerpt when a keyword matched only in the note', () => {
    expect(matchActivity(a, ['三星堆'])?.snippet).toEqual({ field: 'note', text: '和朋友一起看的，三星堆展区人很多' })
  })

  it('prefers the first non-title keyword for the snippet', () => {
    expect(matchActivity(a, ['三星堆', '成都'])?.snippet?.field).toBe('note')
  })
})

describe('locationText', () => {
  it('skips city / province already contained in the name or address', () => {
    expect(locationText(makeActivity({ locationName: '上海博物馆', address: '上海市黄浦区人民大道 201 号', city: '上海市', province: '上海市' })))
      .toBe('上海博物馆 · 上海市黄浦区人民大道 201 号')
  })

  it('handles missing parts', () => {
    expect(locationText(makeActivity({ locationName: '家附近', address: '', city: null, province: null }))).toBe('家附近')
  })
})

describe('excerpt', () => {
  const long = '第一段内容比较长，用来测试截取效果。中间提到了关键词三星堆，后面还有很多很多的文字描述，一直写到结尾。'

  it('centers on the keyword with ellipses on cut sides', () => {
    const s = excerpt(long, '三星堆', 6)
    expect(s).toBe('…提到了关键词三星堆，后面还有很…')
  })

  it('does not add ellipses when the text is short', () => {
    expect(excerpt('三星堆很好看', '三星堆')).toBe('三星堆很好看')
  })

  it('cuts the original text even when normalization changes length', () => {
    expect(excerpt('省略号……之后提到三星堆，以及后面的文字', '三星堆', 3)).toBe('…后提到三星堆，以及…')
  })

  it('collapses line breaks into spaces', () => {
    expect(excerpt('第一行\n\n三星堆', '三星堆')).toBe('第一行 三星堆')
  })
})

describe('splitHighlight', () => {
  it('marks every occurrence of every keyword, merging overlaps', () => {
    expect(splitHighlight('上海·上海大剧院', ['上海', '海大'])).toEqual([
      { text: '上海', hit: true },
      { text: '·', hit: false },
      { text: '上海大', hit: true },
      { text: '剧院', hit: false },
    ])
  })

  it('matches case-insensitively but keeps the original text', () => {
    expect(splitHighlight('Escape Room', ['room'])).toEqual([
      { text: 'Escape ', hit: false },
      { text: 'Room', hit: true },
    ])
  })

  it('maps marks back to the original text when normalization changes length', () => {
    // 「…」归一化为「...」：后面的命中位置不能错位
    expect(splitHighlight('…太震撼了', ['震撼'])).toEqual([
      { text: '…太', hit: false },
      { text: '震撼', hit: true },
      { text: '了', hit: false },
    ])
    // 命中展开字符的一部分时，高亮整个原字符
    expect(splitHighlight('面积 100㎡', ['m'])).toEqual([
      { text: '面积 100', hit: false },
      { text: '㎡', hit: true },
    ])
  })

  it('highlights full-width text with half-width keywords', () => {
    expect(splitHighlight('ＫＴＶ包厢', ['ktv'])).toEqual([
      { text: 'ＫＴＶ', hit: true },
      { text: '包厢', hit: false },
    ])
  })

  it('handles empty text and no keywords', () => {
    expect(splitHighlight('', ['a'])).toEqual([{ text: '', hit: false }])
    expect(splitHighlight('abc', [])).toEqual([{ text: 'abc', hit: false }])
  })
})
