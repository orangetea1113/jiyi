import type { ActivityFormData, Wish, WishFormData } from '../types'

/** 想去清单表单的初始值 */
export function emptyWishForm(): WishFormData {
  return {
    title: '',
    type: 'other',
    locationName: '',
    address: '',
    latitude: null,
    longitude: null,
    province: null,
    city: null,
    note: '',
  }
}

/** 已有项 → 表单数据 */
export function wishToForm(w: Wish): WishFormData {
  const { id: _id, createdAt: _c, updatedAt: _u, ...data } = w
  return data
}

/**
 * 「去过了」：以想去清单中的一项为模板新建记录。
 * 沿用名称、类型与地点；时间取当前，备注是计划时写的（开放时间、票价等），不带入「我的感受」。
 */
export function wishToActivityForm(w: Wish, now = Date.now()): ActivityFormData {
  const startTime = new Date(now)
  startTime.setSeconds(0, 0)
  return {
    title: w.title,
    type: w.type,
    startTime: startTime.getTime(),
    locationName: w.locationName,
    address: w.address,
    latitude: w.latitude,
    longitude: w.longitude,
    province: w.province,
    city: w.city,
    rating: 0,
    cost: null,
    companions: [],
    tags: [],
    note: '',
    photos: [],
  }
}
