import { describe, expect, it, vi } from 'vitest'
import type { Wish, WishFormData } from '../types'
import { emptyWishForm } from '../utils/wish'

vi.mock('../utils/toast', () => ({
  toast: { info: vi.fn(), success: vi.fn(), fail: vi.fn(), clear: vi.fn() },
}))

/** 加载一份全新的 store 模块，模拟重新启动应用（同一测试内共享 IndexedDB） */
async function launch() {
  vi.resetModules()
  const { useWishStore, WISHLIST_KEY } = await import('./useWishStore')
  const db = await import('./db')
  await useWishStore.getState().init()
  return { state: () => useWishStore.getState(), db, WISHLIST_KEY }
}

const form = (overrides: Partial<WishFormData> = {}): WishFormData => ({ ...emptyWishForm(), title: '想去', ...overrides })
const wish = (overrides: Partial<Wish> = {}): Wish => ({
  ...form(),
  id: 'w1',
  createdAt: 100,
  updatedAt: 100,
  ...overrides,
})

describe('想去清单', () => {
  it('初始为空；增改删都会持久化，重新启动后仍在', async () => {
    const first = await launch()
    expect(first.state()).toMatchObject({ status: 'ready', wishes: [] })

    const id = await first.state().addWish(form({ title: '蓬皮杜展', type: 'exhibition' }))
    expect(id).not.toBeNull()
    await first.state().addWish(form({ title: '后加的' }))
    expect(first.state().wishes.map((w) => w.title)).toEqual(['后加的', '蓬皮杜展'])

    expect(await first.state().updateWish(id!, form({ title: '蓬皮杜特展', type: 'exhibition' }))).toBe(true)

    const second = await launch()
    expect(second.state().wishes.map((w) => w.title)).toEqual(['后加的', '蓬皮杜特展'])

    const removed = await second.state().removeWish(id!)
    expect(removed?.title).toBe('蓬皮杜特展')
    expect(await second.state().removeWish('nope')).toBeNull()

    // 撤销：原样恢复（保留 id 与加入时间）
    await second.state().restoreWish(removed!)
    const third = await launch()
    expect(third.state().wishes.find((w) => w.id === id)).toEqual({ ...removed })
  })

  it('读取时丢弃格式不对的数据', async () => {
    const { db, WISHLIST_KEY } = await launch()
    await db.setMeta(WISHLIST_KEY, [wish(), { id: 'bad' }, 'x', wish()])
    const { state } = await launch()
    expect(state().wishes.map((w) => w.id)).toEqual(['w1'])
  })

  it('导入：合并时按 id 保留较新的，覆盖时整体替换', async () => {
    const { state } = await launch()
    await state().importWishes([wish({ id: 'a', title: '旧', updatedAt: 1 }), wish({ id: 'b' })], 'replace')
    expect(state().wishes.map((w) => w.id).sort()).toEqual(['a', 'b'])

    const merged = await state().importWishes(
      [wish({ id: 'a', title: '新', updatedAt: 2 }), wish({ id: 'b', title: '更旧', updatedAt: 0 }), wish({ id: 'c' })],
      'merge',
    )
    expect(merged).toEqual({ added: 1, updated: 1 })
    expect(Object.fromEntries(state().wishes.map((w) => [w.id, w.title]))).toEqual({ a: '新', b: '想去', c: '想去' })

    await state().importWishes([], 'replace')
    expect(state().wishes).toEqual([])
  })
})
