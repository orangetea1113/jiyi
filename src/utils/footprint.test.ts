import { describe, expect, it } from 'vitest'
import { countByProvince, countCities, groupByLocation, heatColor, pointRadius } from './footprint'
import { makeActivity } from '../test/factories'

describe('groupByLocation', () => {
  it('同名且坐标相近的记录合并为一个地点', () => {
    const a = makeActivity({ locationName: '上海博物馆', latitude: 31.22841, longitude: 121.47531 })
    const b = makeActivity({ locationName: '上海博物馆', latitude: 31.22839, longitude: 121.47529 })
    const groups = groupByLocation([a, b])
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ locationName: '上海博物馆', coord: '31.228,121.475' })
    expect(groups[0].activities).toEqual([a, b])
  })

  it('同名不同城的连锁店分开', () => {
    const sh = makeActivity({ locationName: '迷雾山庄', latitude: 31.2, longitude: 121.4 })
    const gz = makeActivity({ locationName: '迷雾山庄', latitude: 23.1, longitude: 113.3 })
    expect(groupByLocation([sh, gz])).toHaveLength(2)
  })

  it('忽略没有地点名或坐标的记录', () => {
    expect(
      groupByLocation([
        makeActivity({ locationName: '' }),
        makeActivity({ latitude: null }),
        makeActivity({ longitude: null }),
      ]),
    ).toEqual([])
  })
})

describe('统计', () => {
  it('按省份计数，忽略无省份记录', () => {
    const counts = countByProvince([
      makeActivity({ province: '上海市' }),
      makeActivity({ province: '上海市' }),
      makeActivity({ province: '四川省' }),
      makeActivity({ province: null }),
    ])
    expect(Object.fromEntries(counts)).toEqual({ 上海市: 2, 四川省: 1 })
  })

  it('统计去重后的城市数', () => {
    expect(
      countCities([
        makeActivity({ city: '成都市' }),
        makeActivity({ city: '成都市' }),
        makeActivity({ city: '杭州市' }),
        makeActivity({ city: null }),
      ]),
    ).toBe(2)
  })
})

describe('heatColor', () => {
  it('0 次不着色（使用底图颜色）', () => {
    expect(heatColor(0, 10)).toBeNull()
  })

  it('最大值取色阶终点（品牌红）', () => {
    expect(heatColor(10, 10)).toBe('rgb(238, 10, 36)')
  })

  it('按平方根取色：1/4 的次数落在色阶中点', () => {
    expect(heatColor(1, 4)).toBe('rgb(247, 193, 193)')
  })

  it('深色模式从暗红起步，终点同样是品牌红', () => {
    expect(heatColor(1, 4, 'dark')).toBe('rgb(143, 37, 50)')
    expect(heatColor(10, 10, 'dark')).toBe('rgb(238, 10, 36)')
  })

  it('次数越多颜色越深', () => {
    const green = (c: string | null) => Number(c!.match(/\d+/g)![1])
    expect(green(heatColor(1, 10))).toBeGreaterThan(green(heatColor(5, 10)))
  })
})

describe('pointRadius', () => {
  it('随次数增大，10 次封顶', () => {
    expect(pointRadius(1)).toBe(5)
    expect(pointRadius(3)).toBe(7)
    expect(pointRadius(10)).toBe(14)
    expect(pointRadius(50)).toBe(14)
  })
})
