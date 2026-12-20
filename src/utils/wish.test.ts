import { describe, expect, it } from 'vitest'
import type { Wish } from '../types'
import { emptyWishForm, wishToActivityForm, wishToForm } from './wish'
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
