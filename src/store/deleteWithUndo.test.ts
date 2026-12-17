import { describe, expect, it, vi } from 'vitest'
import { makeActivity } from '../test/factories'
import type { PhotoRecord } from '../types'

vi.mock('../utils/toast', () => ({
  toast: { info: vi.fn(), success: vi.fn(), fail: vi.fn() },
}))

/** 加载全新的模块（与 useActivityStore.test 一致），返回删除流程用到的各部分 */
async function launch() {
  vi.resetModules()
  const { useActivityStore } = await import('./useActivityStore')
  const { deleteWithUndo } = await import('./deleteWithUndo')
  const undo = await import('../utils/undo')
  const db = await import('./db')
  await useActivityStore.getState().init()
  await useActivityStore.getState().importActivities([], 'replace')
  return { state: () => useActivityStore.getState(), deleteWithUndo, undo, db }
}

const photo = (id: string): PhotoRecord => ({
  id,
  blob: new Blob([new Uint8Array([1])], { type: 'image/jpeg' }),
  thumb: null,
  createdAt: Date.now(),
})

/** 等待撤销回调里的异步写入完成 */
const settle = () => new Promise((r) => setTimeout(r, 20))

describe('删除并可撤销', () => {
  it('删除后显示提示；撤销恢复记录与照片', async () => {
    const { state, deleteWithUndo, undo, db } = await launch()
    await db.putPhoto(photo('p1'))
    const a = makeActivity({ title: '展览', photos: ['p1'] })
    await state().importActivities([a], 'merge')

    expect(await deleteWithUndo(a.id)).toBe(true)
    expect(state().activities).toEqual([])
    expect(undo.getUndo()?.message).toBe('已删除「展览」')

    undo.undo()
    await settle()
    expect(state().activities).toEqual([a])
    expect(await db.getPhoto('p1')).toBeDefined()
  })

  it('提示过期后删除照片', async () => {
    const { state, deleteWithUndo, undo, db } = await launch()
    await db.putPhoto(photo('p1'))
    const a = makeActivity({ photos: ['p1'] })
    await state().importActivities([a], 'merge')

    // 只伪造 setTimeout：fake-indexeddb 靠 setImmediate 调度，不能一起伪造
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      await deleteWithUndo(a.id)
      vi.advanceTimersByTime(undo.UNDO_DURATION)
    } finally {
      vi.useRealTimers()
    }
    await settle()
    expect(undo.getUndo()).toBeNull()
    expect(await db.getPhoto('p1')).toBeUndefined()
  })

  it('写入失败时不显示撤销提示', async () => {
    const { deleteWithUndo, undo } = await launch()
    expect(await deleteWithUndo('missing')).toBe(false)
    expect(undo.getUndo()).toBeNull()
  })
})
