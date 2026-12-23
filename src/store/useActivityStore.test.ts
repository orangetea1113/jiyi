import { describe, expect, it, vi } from 'vitest'
import { MOCK_ACTIVITIES } from '../data/mockData'
import { makeActivity } from '../test/factories'
import type { ActivityFormData, PhotoRecord } from '../types'

// 轻提示依赖 antd-mobile（需要 DOM），这里换成可断言的假实现
vi.mock('../utils/toast', () => ({
  toast: { info: vi.fn(), success: vi.fn(), fail: vi.fn(), clear: vi.fn() },
}))

/**
 * 加载一份全新的 store 模块，模拟「打开一个新标签页 / 重新启动应用」。
 * 同一个测试内多次调用共享同一个 IndexedDB（setup.ts 在每个测试前重建）。
 */
async function launch() {
  vi.resetModules()
  const { useActivityStore } = await import('./useActivityStore')
  const db = await import('./db')
  const { toast } = await import('../utils/toast')
  await useActivityStore.getState().init()
  return { store: useActivityStore, state: () => useActivityStore.getState(), db, toast }
}

const formData = (overrides: Partial<ActivityFormData> = {}): ActivityFormData => {
  const { id: _id, createdAt: _c, updatedAt: _u, ...data } = makeActivity()
  return { ...data, ...overrides }
}

const ids = (list: { id: string }[]) => list.map((a) => a.id).sort()

describe('首次启动', () => {
  it('没有旧数据时写入示例数据并标记已初始化', async () => {
    const { state, db } = await launch()
    expect(state().status).toBe('ready')
    expect(ids(state().activities)).toEqual(ids(MOCK_ACTIVITIES))
    expect(await db.isInitialized()).toBe(true)
    expect(ids(await db.loadActivities())).toEqual(ids(MOCK_ACTIVITIES))
  })

  it('迁移旧版 localStorage 数据，写入成功后清除旧数据', async () => {
    const legacy = [makeActivity({ id: 'old-1' })]
    localStorage.setItem('ji-yi-store', JSON.stringify({ state: { activities: legacy }, version: 2 }))

    const { state } = await launch()
    expect(state().activities).toEqual(legacy)
    expect(localStorage.getItem('ji-yi-store')).toBeNull()
  })

  it('旧记录没有花费、同行人、标签、类型专属字段：读取时补齐', async () => {
    const legacy = makeActivity({ id: 'old-1' }) as Partial<ReturnType<typeof makeActivity>>
    delete legacy.cost
    delete legacy.companions
    delete legacy.tags
    delete legacy.details
    localStorage.setItem('ji-yi-store', JSON.stringify({ state: { activities: [legacy] }, version: 2 }))

    const first = await launch()
    expect(first.state().activities[0]).toMatchObject({ cost: null, companions: [], tags: [], details: {} })

    // 直接写入数据库的旧结构记录，重新启动后同样补齐
    const raw = makeActivity({ id: 'old-2' }) as Partial<ReturnType<typeof makeActivity>>
    delete raw.cost
    delete raw.tags
    delete raw.details
    const idb = await (await import('idb')).openDB('ji-yi')
    await idb.put('activities', raw)
    idb.close()
    const second = await launch()
    expect(second.state().activities.find((a) => a.id === 'old-2')).toMatchObject({ cost: null, tags: [], details: {} })
  })

  it('用户删光记录后再次启动，不会重新写入示例数据', async () => {
    const first = await launch()
    await first.state().importActivities([], 'replace')

    const second = await launch()
    expect(second.state().activities).toEqual([])
  })

  it('并发调用 init 只加载一次', async () => {
    const { state } = await launch()
    const spy = vi.spyOn(IDBObjectStore.prototype, 'getAll')
    await Promise.all([state().init(), state().init()])
    expect(spy).not.toHaveBeenCalled()
  })

  it('无法打开 IndexedDB 时进入 error 状态', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    const { state } = await launch()
    expect(state().status).toBe('error')
  })
})

describe('增删改', () => {
  it('新增、更新、删除都写入存储，重新启动后仍在', async () => {
    const { state } = await launch()

    const id = (await state().addActivity(formData({ title: '新记录' })))!
    expect(id).toBeTruthy()
    expect(state().activities[0]).toMatchObject({ id, title: '新记录' })

    expect(await state().updateActivity(id, { title: '改过的', rating: 2 })).toBe(true)
    let reopened = await launch()
    expect(reopened.state().activities.find((a) => a.id === id)).toMatchObject({ title: '改过的', rating: 2 })

    expect(await reopened.state().deleteActivity(id)).toMatchObject({ id, title: '改过的' })
    reopened = await launch()
    expect(reopened.state().activities.some((a) => a.id === id)).toBe(false)
  })

  it('更新时刷新 updatedAt，保留 createdAt', async () => {
    const { state } = await launch()
    const id = (await state().addActivity(formData()))!
    const before = state().activities.find((a) => a.id === id)!

    vi.spyOn(Date, 'now').mockReturnValue(before.updatedAt + 5000)
    await state().updateActivity(id, { note: 'x' })
    const after = state().activities.find((a) => a.id === id)!
    expect(after.updatedAt).toBe(before.updatedAt + 5000)
    expect(after.createdAt).toBe(before.createdAt)
  })

  it('更新不存在的记录返回 false', async () => {
    const { state } = await launch()
    expect(await state().updateActivity('nope', { title: 'x' })).toBe(false)
  })
})

describe('写入失败', () => {
  it('存储已满：返回失败、界面与存储都不变，并提示空间不足', async () => {
    const { state, db, toast } = await launch()
    const before = state().activities

    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

    expect(await state().addActivity(formData())).toBeNull()
    expect(await state().updateActivity(before[0].id, { title: 'x' })).toBe(false)
    expect(await state().importActivities([makeActivity()], 'merge')).toBeNull()

    expect(state().activities).toBe(before)
    vi.restoreAllMocks()
    expect(ids(await db.loadActivities())).toEqual(ids(before))
    expect(toast.fail).toHaveBeenCalledWith(expect.stringContaining('存储空间不足'), 3000)
  })

  it('其它错误提示「保存失败」', async () => {
    const { state, toast } = await launch()
    vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(() => {
      throw new Error('boom')
    })
    expect(await state().deleteActivity(state().activities[0].id)).toBeNull()
    expect(toast.fail).toHaveBeenCalledWith('保存失败，请重试', 3000)
  })
})

describe('示例数据与导入', () => {
  it('清除示例数据只删除示例记录', async () => {
    const { state } = await launch()
    const id = (await state().addActivity(formData()))!

    expect(await state().clearDemoData()).toBe(true)
    expect(ids(state().activities)).toEqual([id])

    const reopened = await launch()
    expect(ids(reopened.state().activities)).toEqual([id])
  })

  it('合并导入：新增 + 按 updatedAt 更新，只写入变动的记录', async () => {
    const { state } = await launch()
    await state().importActivities([], 'replace')
    const existing = makeActivity({ updatedAt: 100 })
    await state().importActivities([existing], 'merge')

    const putSpy = vi.spyOn(IDBObjectStore.prototype, 'put')
    const added = makeActivity()
    const result = await state().importActivities(
      [{ ...existing, title: '备份中的新版本', updatedAt: 200 }, added],
      'merge',
    )

    expect(result).toEqual({ added: 1, updated: 1 })
    expect(putSpy).toHaveBeenCalledTimes(2)
    const reopened = await launch()
    expect(reopened.state().activities.find((a) => a.id === existing.id)?.title).toBe('备份中的新版本')
    expect(ids(reopened.state().activities)).toEqual(ids([existing, added]))
  })

  it('覆盖导入：替换全部记录', async () => {
    const { state } = await launch()
    const incoming = [makeActivity(), makeActivity()]
    expect(await state().importActivities(incoming, 'replace')).toEqual({ added: 2, updated: 0 })

    const reopened = await launch()
    expect(ids(reopened.state().activities)).toEqual(ids(incoming))
  })
})

describe('照片', () => {
  const JPEG = 'data:image/jpeg;base64,AQID'
  const photo = (id: string): PhotoRecord => ({
    id,
    blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }),
    thumb: null,
    createdAt: Date.now(),
  })

  it('编辑时移除的照片删除；删除记录时照片保留到撤销期限过后', async () => {
    const { state, db } = await launch()
    await Promise.all(['p1', 'p2', 'p3'].map((id) => db.putPhoto(photo(id))))
    const a = (await state().addActivity(formData({ photos: ['p1', 'p2'] })))!
    const b = (await state().addActivity(formData({ photos: ['p3'] })))!

    expect(await state().updateActivity(a, { photos: ['p2'] })).toBe(true)
    expect(await db.getPhoto('p1')).toBeUndefined()
    expect(await db.getPhoto('p2')).toBeDefined()

    const removed = (await state().deleteActivity(b))!
    expect(await db.getPhoto('p3')).toBeDefined()
    await state().purgeDeletedPhotos(removed)
    expect(await db.getPhoto('p3')).toBeUndefined()
    expect(await db.getPhoto('p2')).toBeDefined()
  })

  it('撤销删除：记录原样恢复，照片不会被删除', async () => {
    const { state, db } = await launch()
    await db.putPhoto(photo('p1'))
    const id = (await state().addActivity(formData({ photos: ['p1'] })))!
    const original = state().activities.find((a) => a.id === id)!

    const removed = (await state().deleteActivity(id))!
    expect(removed).toEqual(original)
    expect(state().activities.some((a) => a.id === id)).toBe(false)

    expect(await state().restoreActivity(removed)).toBe(true)
    expect(state().activities.find((a) => a.id === id)).toEqual(original)
    // 已恢复的记录：撤销期限的照片清理不生效
    await state().purgeDeletedPhotos(removed)
    expect(await db.getPhoto('p1')).toBeDefined()

    const reopened = await launch()
    expect(reopened.state().activities.find((a) => a.id === id)).toEqual(original)
  })

  it('删除不存在的记录返回 null', async () => {
    const { state } = await launch()
    expect(await state().deleteActivity('missing')).toBeNull()
  })

  it('合并导入：内联照片转存到照片库；重复导入同一份备份不产生多余照片', async () => {
    const { state, db } = await launch()
    const backup = makeActivity({ photos: [JPEG] })

    await state().importActivities([backup], 'merge')
    const imported = state().activities.find((a) => a.id === backup.id)!
    expect(imported.photos).toHaveLength(1)
    expect(imported.photos[0]).not.toBe(JPEG)
    expect((await db.getPhoto(imported.photos[0]))?.blob.type).toBe('image/jpeg')

    const putSpy = vi.spyOn(IDBObjectStore.prototype, 'put')
    expect(await state().importActivities([backup], 'merge')).toEqual({ added: 0, updated: 0 })
    expect(putSpy).not.toHaveBeenCalled()

    // 备份中的新版本：替换记录，旧照片删除
    putSpy.mockRestore()
    await state().importActivities([{ ...backup, updatedAt: backup.updatedAt + 1 }], 'merge')
    const updated = state().activities.find((a) => a.id === backup.id)!
    expect(updated.photos[0]).not.toBe(imported.photos[0])
    expect(await db.getPhoto(imported.photos[0])).toBeUndefined()
    expect(await db.getPhoto(updated.photos[0])).toBeDefined()

    const reopened = await launch()
    expect(reopened.state().activities.find((a) => a.id === backup.id)).toEqual(updated)
  })

  it('覆盖导入：删除原有记录的照片，转存备份中的照片', async () => {
    const { state, db } = await launch()
    await db.putPhoto(photo('old'))
    await state().addActivity(formData({ photos: ['old'] }))

    await state().importActivities([makeActivity({ photos: [JPEG] })], 'replace')
    expect(await db.getPhoto('old')).toBeUndefined()
    const [only] = state().activities
    expect(await db.getPhoto(only.photos[0])).toBeDefined()
  })

  it('迁移旧版 localStorage 数据时转存内联照片', async () => {
    const legacy = [makeActivity({ id: 'old-1', photos: [JPEG] })]
    localStorage.setItem('ji-yi-store', JSON.stringify({ state: { activities: legacy }, version: 2 }))

    const { state, db } = await launch()
    const [migrated] = state().activities
    expect(migrated.photos[0]).not.toBe(JPEG)
    expect(await db.getPhoto(migrated.photos[0])).toBeDefined()
  })
})

describe('跨标签页同步', () => {
  it('一个标签页写入后，另一个标签页自动重新读取', async () => {
    const tabA = await launch()
    const tabB = await launch()

    const id = (await tabA.state().addActivity(formData({ title: 'A 写的' })))!
    await vi.waitFor(() => {
      expect(tabB.state().activities.some((a) => a.id === id)).toBe(true)
    })
  })
})
