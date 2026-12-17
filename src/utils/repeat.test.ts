import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { repeatFormData } from './repeat'

describe('再记一次', () => {
  const source = makeActivity({
    title: '不眠之夜',
    type: 'performance',
    locationName: '麦金侬酒店',
    address: '静安区北京西路 1028 号',
    latitude: 31.23,
    longitude: 121.46,
    province: '上海市',
    city: '上海市',
    rating: 5,
    note: '很震撼',
    photos: ['photo-1'],
  })

  it('沿用类型、名称与地点', () => {
    const data = repeatFormData(source)
    expect(data).toMatchObject({
      title: '不眠之夜',
      type: 'performance',
      locationName: '麦金侬酒店',
      address: '静安区北京西路 1028 号',
      latitude: 31.23,
      longitude: 121.46,
      province: '上海市',
      city: '上海市',
    })
  })

  it('时间取当前（精确到分钟），评分、感受、照片留空', () => {
    const now = new Date(2026, 11, 17, 14, 30, 45, 500).getTime()
    const data = repeatFormData(source, now)
    expect(data.startTime).toBe(new Date(2026, 11, 17, 14, 30).getTime())
    expect(data.rating).toBe(0)
    expect(data.note).toBe('')
    expect(data.photos).toEqual([])
  })

  it('不包含 id 与时间戳字段', () => {
    const data = repeatFormData(source) as unknown as Record<string, unknown>
    expect(data).not.toHaveProperty('id')
    expect(data).not.toHaveProperty('createdAt')
    expect(data).not.toHaveProperty('updatedAt')
  })
})
