import type { Activity } from '../types'

let seq = 0

/** 构造一条合法的活动记录，按需覆盖字段 */
export function makeActivity(overrides: Partial<Activity> = {}): Activity {
  seq += 1
  const t = new Date(2026, 7, 15, 19, 0).getTime()
  return {
    id: `test-${seq}`,
    title: `测试活动 ${seq}`,
    type: 'exhibition',
    startTime: t,
    locationName: '上海博物馆',
    address: '人民大道 201 号',
    latitude: 31.2284,
    longitude: 121.4753,
    province: '上海市',
    city: '上海市',
    rating: 4,
    cost: null,
    companions: [],
    tags: [],
    note: '',
    details: {},
    photos: [],
    createdAt: t,
    updatedAt: t,
    ...overrides,
  }
}
