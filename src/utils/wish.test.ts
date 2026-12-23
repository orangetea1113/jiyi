import { describe, expect, it } from 'vitest'
import type { Wish } from '../types'
import {
  countDueSoon,
  daysUntilDeadline,
  deadlineState,
  deadlineText,
  emptyWishForm,
  normalizeDeadline,
  sortWishes,
  wishToActivityForm,
  wishToForm,
} from './wish'
import { poiToastText, withLocationName, withPoi } from './locationForm'

const wish: Wish = {
  ...emptyWishForm(),
  id: 'w1',
  title: '蓬皮杜展',
  type: 'exhibition',
  locationName: '西岸美术馆',
  address: '龙腾大道 2600 号',
  latitude: 31.17,
  longitude: 121.46,
  province: '上海市',
  city: '上海市',
  note: '周一闭馆，要预约',
  createdAt: 1,
  updatedAt: 2,
}

describe('想去 → 记录', () => {
  it('沿用名称、类型、地点；时间取当前（到分钟），备注不带入感受', () => {
    const now = new Date(2026, 11, 20, 15, 4, 59).getTime()
    expect(wishToActivityForm(wish, now)).toEqual({
      title: '蓬皮杜展',
      type: 'exhibition',
      startTime: new Date(2026, 11, 20, 15, 4).getTime(),
      locationName: '西岸美术馆',
      address: '龙腾大道 2600 号',
      latitude: 31.17,
      longitude: 121.46,
      province: '上海市',
      city: '上海市',
      rating: 0,
      cost: null,
      companions: [],
      tags: [],
      note: '',
      details: {},
      photos: [],
    })
  })

  it('表单数据不含 id 与时间戳', () => {
    expect(wishToForm(wish)).not.toHaveProperty('id')
    expect(wishToForm(wish)).not.toHaveProperty('createdAt')
  })
})

describe('表单地点字段', () => {
  const poi = { name: 'X', address: 'POI 地址', province: '四川省', city: '成都市', district: '', latitude: 30.6, longitude: 104.0 }

  it('选中 POI 回填坐标与省市，地址仅在为空时填充', () => {
    expect(withPoi({ ...wish, address: '' }, poi)).toMatchObject({ latitude: 30.6, province: '四川省', address: 'POI 地址' })
    expect(withPoi(wish, poi).address).toBe('龙腾大道 2600 号')
    expect(poiToastText(poi)).toBe('已定位：四川省 成都市')
    expect(poiToastText({ ...poi, province: '上海市', city: '上海市' })).toBe('已定位：上海市')
    expect(poiToastText({ ...poi, province: '' })).toBeNull()
  })

  it('手动改名称时清空坐标（未配置高德时保留）', () => {
    expect(withLocationName(wish, '别处', true)).toMatchObject({ locationName: '别处', latitude: null, province: null })
    expect(withLocationName(wish, '别处', false)).toMatchObject({ locationName: '别处', latitude: 31.17 })
  })
})

describe('截止日期', () => {
  const now = new Date(2026, 11, 23, 22, 30)
  const w = (deadline: string | null, createdAt = 1, id = `w-${deadline}-${createdAt}`): Wish => ({
    ...wish,
    id,
    deadline,
    createdAt,
  })

  it('只接受存在的本地日期', () => {
    expect(normalizeDeadline('2027-01-05')).toBe('2027-01-05')
    expect(normalizeDeadline('2027-02-30')).toBeNull()
    expect(normalizeDeadline('2027-1-5')).toBeNull()
    expect(normalizeDeadline(20270105)).toBeNull()
    expect(normalizeDeadline(undefined)).toBeNull()
  })

  it('按自然日算剩余天数，不受当前时刻影响', () => {
    expect(daysUntilDeadline('2026-12-23', now)).toBe(0)
    expect(daysUntilDeadline('2026-12-24', now)).toBe(1)
    expect(daysUntilDeadline('2027-01-05', now)).toBe(13)
    expect(daysUntilDeadline('2026-12-20', now)).toBe(-3)
  })

  it('跨过夏令时切换也是整天数', () => {
    // 部分时区 3 月某天只有 23 小时；本地时区无夏令时时同样成立
    expect(daysUntilDeadline('2027-04-01', new Date(2027, 2, 1, 23, 59))).toBe(31)
  })

  it('状态与文字：今天截止、7 天内、更晚、已结束', () => {
    expect(deadlineState(w(null), now)).toEqual({ kind: 'none' })
    expect(deadlineText(w(null), now)).toBe('')
    expect(deadlineText(w('2026-12-23'), now)).toBe('今天截止')
    expect(deadlineText(w('2026-12-30'), now)).toBe('还剩 7 天 · 12月30日截止')
    expect(deadlineState(w('2026-12-31'), now).kind).toBe('later')
    expect(deadlineText(w('2027-01-05'), now)).toBe('2027年1月5日截止')
    expect(deadlineText(w('2026-12-20'), now)).toBe('已于 12月20日截止')
  })

  it('统计 7 天内截止且未结束的项', () => {
    const list = [w('2026-12-23'), w('2026-12-30'), w('2026-12-31'), w('2026-12-22'), w(null)]
    expect(countDueSoon(list, now)).toBe(2)
  })

  it('排序：快截止的在前，没有截止日期的按加入时间，已结束的在最后', () => {
    const list = [
      w(null, 10, 'old'),
      w('2026-12-20', 1, 'ended-earlier'),
      w('2027-01-05', 1, 'later'),
      w(null, 20, 'new'),
      w('2026-12-22', 1, 'ended-yesterday'),
      w('2026-12-23', 1, 'today'),
      w('2026-12-25', 1, 'soon'),
    ]
    expect(sortWishes(list, now).map((x) => x.id)).toEqual([
      'today',
      'soon',
      'later',
      'new',
      'old',
      'ended-yesterday',
      'ended-earlier',
    ])
  })

  it('「去过了」不带入截止日期', () => {
    expect(wishToActivityForm(w('2027-01-05'))).not.toHaveProperty('deadline')
  })
})
