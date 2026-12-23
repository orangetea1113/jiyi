import { describe, expect, it, vi } from 'vitest'
import { makeActivity } from '../test/factories'

vi.mock('../utils/toast', () => ({
  toast: { info: vi.fn(), success: vi.fn(), fail: vi.fn(), clear: vi.fn() },
}))

/** 重新加载全部 store 模块，模拟重新启动应用（同一测试内共享 IndexedDB） */
async function launch() {
  vi.resetModules()
  const { useTypeStore } = await import('./useTypeStore')
  const { useActivityStore } = await import('./useActivityStore')
  const { useWishStore } = await import('./useWishStore')
  const types = await import('../constants/activityTypes')
  const { deleteCustomType, countTypeUsage } = await import('./deleteCustomType')
  await Promise.all([useTypeStore.getState().init(), useActivityStore.getState().init(), useWishStore.getState().init()])
  return {
    types: () => useTypeStore.getState(),
    activities: () => useActivityStore.getState(),
    wishes: () => useWishStore.getState(),
    registry: types,
    deleteCustomType,
    countTypeUsage,
  }
}

const data = { label: '演唱会', icon: '🎤', color: '#e6a23c' }

describe('自定义类型', () => {
  it('新增后进入类型注册表，并持久化', async () => {
    const first = await launch()
    const created = await first.types().addType(data)
    expect(created?.id).toMatch(/^c-/)
    expect(first.registry.getTypeConfig(created!.id).label).toBe('演唱会')

    expect(await first.types().updateType(created!.id, { ...data, label: 'Live' })).toBe(true)

    const second = await launch()
    expect(second.types().types.map((t) => t.label)).toEqual(['Live'])
    expect(second.registry.getTypeConfig(created!.id).label).toBe('Live')
  })

  it('达到上限时不再新增', async () => {
    const { types } = await launch()
    for (let i = 0; i < 20; i++) await types().addType({ ...data, label: `t${i}` })
    expect(await types().addType({ ...data, label: 'one more' })).toBeNull()
    expect(types().types).toHaveLength(20)
  })

  it('删除：用到它的记录与想去清单改归「其他」，再删除类型', async () => {
    const app = await launch()
    const t = (await app.types().addType(data))!
    await app.activities().importActivities(
      [makeActivity({ id: 'a1', type: t.id }), makeActivity({ id: 'a2', type: 'exhibition' })],
      'merge',
    )
    await app.wishes().addWish({
      title: '想去', type: t.id, locationName: '', address: '', latitude: null, longitude: null,
      province: null, city: null, note: '', deadline: null,
    })
    expect(app.countTypeUsage(t.id)).toEqual({ activities: 1, wishes: 1 })

    expect(await app.deleteCustomType(t.id)).toBe(true)
    expect(app.types().types).toEqual([])

    const after = await launch()
    expect(after.activities().activities.find((a) => a.id === 'a1')?.type).toBe('other')
    expect(after.activities().activities.find((a) => a.id === 'a2')?.type).toBe('exhibition')
    expect(after.wishes().wishes[0].type).toBe('other')
  })

  it('导入：按 id 合并，保留较新的', async () => {
    const { types } = await launch()
    await types().importTypes([{ id: 'c-x', ...data, createdAt: 1, updatedAt: 1 }], 'merge')
    await types().importTypes(
      [{ id: 'c-x', ...data, label: '新名字', createdAt: 1, updatedAt: 2 }, { id: 'c-y', ...data, label: '桌游', createdAt: 2, updatedAt: 2 }],
      'merge',
    )
    expect(types().types.map((t) => t.label)).toEqual(['新名字', '桌游'])
  })
})
