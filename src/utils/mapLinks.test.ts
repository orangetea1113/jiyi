import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { addressText, amapNavigationUrl, amapViewUrl } from './mapLinks'

const params = (url: string | null) => Object.fromEntries(new URL(url!).searchParams)

describe('高德地图链接', () => {
  it('有坐标：标点查看与导航，经度在前，名称取地点名', () => {
    const a = makeActivity({ locationName: '上海博物馆', latitude: 31.2284, longitude: 121.4753 })

    const view = amapViewUrl(a)!
    expect(view.startsWith('https://uri.amap.com/marker?')).toBe(true)
    expect(params(view)).toMatchObject({
      position: '121.4753,31.2284',
      name: '上海博物馆',
      coordinate: 'gaode',
      callnative: '1',
    })

    const nav = amapNavigationUrl(a)!
    expect(nav.startsWith('https://uri.amap.com/navigation?')).toBe(true)
    expect(params(nav)).toMatchObject({ to: '121.4753,31.2284,上海博物馆', coordinate: 'gaode' })
  })

  it('有坐标但没有地点名：用活动标题作名称', () => {
    const a = makeActivity({ title: '看展', locationName: ' ', latitude: 1, longitude: 2 })
    expect(params(amapViewUrl(a)).name).toBe('看展')
  })

  it('没有坐标：按地点名与地址搜索，带上城市；不能导航', () => {
    const a = makeActivity({ locationName: '某剧场', address: '人民路 1 号', city: '成都市', latitude: null, longitude: null })
    const view = amapViewUrl(a)!
    expect(view.startsWith('https://uri.amap.com/search?')).toBe(true)
    expect(params(view)).toMatchObject({ keyword: '某剧场 人民路 1 号', city: '成都市' })
    expect(amapNavigationUrl(a)).toBeNull()
  })

  it('既没有坐标也没有地点：不提供地图链接', () => {
    const a = makeActivity({ locationName: '', address: '', latitude: null, longitude: null, city: null })
    expect(amapViewUrl(a)).toBeNull()
    expect(addressText(a)).toBe('')
  })

  it('复制用的地址文本', () => {
    expect(addressText(makeActivity({ locationName: '上海博物馆', address: ' 人民大道 201 号 ' }))).toBe(
      '上海博物馆 人民大道 201 号',
    )
    expect(addressText(makeActivity({ locationName: '', address: '人民大道' }))).toBe('人民大道')
  })
})
