import { create } from 'zustand'
import { toast } from '../utils/toast'
import { mergeActivities, toWishes, type ImportMode } from '../utils/backup'
import { createId } from '../utils/id'
import type { ActivityType, Wish, WishFormData } from '../types'
import { getMeta, isQuotaError, setMeta } from './db'

/**
 * 想去清单
 *
 * 整个清单作为一个数组存在 IndexedDB 的 meta 存储（key：wishlist）：条数是个人清单级别，
 * 每次整体写入即可，不必为此新增存储、升级数据库。多个标签页之间通过 BroadcastChannel 同步。
 */

export const WISHLIST_KEY = 'wishlist'

interface WishStore {
  wishes: Wish[]
  status: 'loading' | 'ready' | 'error'
  init: () => Promise<void>
  reload: () => Promise<void>
  /** 返回新项的 id；写入失败返回 null（已提示原因） */
  addWish: (data: WishFormData) => Promise<string | null>
  updateWish: (id: string, data: WishFormData) => Promise<boolean>
  /** 返回被删除的项（撤销时用）；不存在或写入失败返回 null */
  removeWish: (id: string) => Promise<Wish | null>
  restoreWish: (wish: Wish) => Promise<boolean>
  /** 把某类型的项全部改为另一类型（删除自定义类型时用） */
  retypeWishes: (from: string, to: ActivityType) => Promise<boolean>
  /** 导入备份中的清单：合并（按 id，保留较新的）或覆盖；返回新增 / 更新条数，失败返回 null */
  importWishes: (incoming: Wish[], mode: ImportMode) => Promise<{ added: number; updated: number } | null>
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ji-yi-wishes') : null

const load = async () => toWishes(await getMeta(WISHLIST_KEY))

/** 新加入的排在前面 */
const sorted = (list: Wish[]) => [...list].sort((a, b) => b.createdAt - a.createdAt)

async function persist(wishes: Wish[]): Promise<boolean> {
  try {
    await setMeta(WISHLIST_KEY, wishes)
    channel?.postMessage('changed')
    return true
  } catch (err) {
    console.error('[wishes] 写入失败', err)
    toast.fail(isQuotaError(err) ? '存储空间不足，本次修改未能保存' : '保存失败，请重试', 3000)
    return false
  }
}

let initPromise: Promise<void> | null = null

export const useWishStore = create<WishStore>()((set, get) => {
  /** 计算新清单并写入；成功后才更新内存中的状态 */
  const commit = async (next: Wish[]) => {
    const list = sorted(next)
    if (!(await persist(list))) return false
    set({ wishes: list })
    return true
  }

  return {
    wishes: [],
    status: 'loading',

    init: () => {
      initPromise ??= (async () => {
        try {
          set({ wishes: sorted(await load()), status: 'ready' })
        } catch (err) {
          console.error('[wishes] 加载失败', err)
          set({ status: 'error' })
        }
      })()
      return initPromise
    },

    reload: async () => {
      if (get().status !== 'ready') return
      try {
        set({ wishes: sorted(await load()) })
      } catch (err) {
        console.error('[wishes] 重新读取失败', err)
      }
    },

    addWish: async (data) => {
      const now = Date.now()
      const wish: Wish = { ...data, id: createId(), createdAt: now, updatedAt: now }
      return (await commit([wish, ...get().wishes])) ? wish.id : null
    },

    updateWish: async (id, data) => {
      const old = get().wishes.find((w) => w.id === id)
      if (!old) return false
      return commit(get().wishes.map((w) => (w.id === id ? { ...old, ...data, updatedAt: Date.now() } : w)))
    },

    removeWish: async (id) => {
      const removed = get().wishes.find((w) => w.id === id)
      if (!removed) return null
      return (await commit(get().wishes.filter((w) => w.id !== id))) ? removed : null
    },

    restoreWish: (wish) => commit([wish, ...get().wishes.filter((w) => w.id !== wish.id)]),

    retypeWishes: async (from, to) => {
      if (!get().wishes.some((w) => w.type === from)) return true
      const now = Date.now()
      return commit(get().wishes.map((w) => (w.type === from ? { ...w, type: to, updatedAt: now } : w)))
    },

    importWishes: async (incoming, mode) => {
      if (mode === 'replace') {
        return (await commit(incoming)) ? { added: incoming.length, updated: 0 } : null
      }
      const result = mergeActivities(get().wishes, incoming)
      if (result.changed.length === 0) return { added: 0, updated: 0 }
      return (await commit(result.activities)) ? { added: result.added, updated: result.updated } : null
    },
  }
})

export const useWish = (id: string | undefined) =>
  useWishStore((s) => (id ? s.wishes.find((w) => w.id === id) : undefined))

if (channel) {
  const onMessage = () => void useWishStore.getState().reload()
  channel.addEventListener('message', onMessage)
  import.meta.hot?.dispose(() => {
    channel.removeEventListener('message', onMessage)
    channel.close()
  })
}
