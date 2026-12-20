import { create } from 'zustand'
import { toast } from '../utils/toast'
import { createId } from '../utils/id'
import { mergeActivities, type ImportMode } from '../utils/backup'
import { MAX_CUSTOM_TYPES, toCustomTypes } from '../utils/customTypes'
import { setCustomTypes } from '../constants/activityTypes'
import type { CustomType } from '../types'
import { getMeta, isQuotaError, setMeta } from './db'

/**
 * 自定义活动类型
 *
 * 整个列表存在 IndexedDB 的 meta 存储（key：customTypes），条数很少，整体写入即可。
 * 每次读取、修改后同步到 constants/activityTypes 的类型注册表；多个标签页通过 BroadcastChannel 同步。
 * 删除类型见 store/deleteCustomType（先把用到它的记录改归「其他」）。
 */

export const CUSTOM_TYPES_KEY = 'customTypes'

export type CustomTypeData = Pick<CustomType, 'label' | 'icon' | 'color'>

interface TypeStore {
  types: CustomType[]
  status: 'loading' | 'ready' | 'error'
  init: () => Promise<void>
  reload: () => Promise<void>
  /** 返回新类型；已达上限或写入失败返回 null（已提示原因） */
  addType: (data: CustomTypeData) => Promise<CustomType | null>
  updateType: (id: string, data: CustomTypeData) => Promise<boolean>
  removeType: (id: string) => Promise<boolean>
  /** 导入备份中的类型：合并（按 id，保留较新的）或覆盖 */
  importTypes: (incoming: CustomType[], mode: ImportMode) => Promise<boolean>
}

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ji-yi-types') : null

const load = async () => toCustomTypes(await getMeta(CUSTOM_TYPES_KEY))

let initPromise: Promise<void> | null = null

export const useTypeStore = create<TypeStore>()((set, get) => {
  const apply = (types: CustomType[]) => {
    setCustomTypes(types)
    set({ types })
  }

  /** 写入新列表；成功后才更新内存与注册表 */
  const commit = async (next: CustomType[]) => {
    const list = [...next].sort((a, b) => a.createdAt - b.createdAt)
    try {
      await setMeta(CUSTOM_TYPES_KEY, list)
    } catch (err) {
      console.error('[types] 写入失败', err)
      toast.fail(isQuotaError(err) ? '存储空间不足，本次修改未能保存' : '保存失败，请重试', 3000)
      return false
    }
    apply(list)
    channel?.postMessage('changed')
    return true
  }

  return {
    types: [],
    status: 'loading',

    init: () => {
      initPromise ??= (async () => {
        try {
          apply(await load())
          set({ status: 'ready' })
        } catch (err) {
          // 读不到自定义类型不影响使用：相关记录暂时显示为「其他」
          console.error('[types] 加载失败', err)
          set({ status: 'error' })
        }
      })()
      return initPromise
    },

    reload: async () => {
      if (get().status !== 'ready') return
      try {
        apply(await load())
      } catch (err) {
        console.error('[types] 重新读取失败', err)
      }
    },

    addType: async (data) => {
      if (get().types.length >= MAX_CUSTOM_TYPES) {
        toast.info(`最多 ${MAX_CUSTOM_TYPES} 个自定义类型`)
        return null
      }
      const now = Date.now()
      const type: CustomType = { ...data, id: `c-${createId()}`, createdAt: now, updatedAt: now }
      return (await commit([...get().types, type])) ? type : null
    },

    updateType: async (id, data) => {
      if (!get().types.some((t) => t.id === id)) return false
      return commit(get().types.map((t) => (t.id === id ? { ...t, ...data, updatedAt: Date.now() } : t)))
    },

    removeType: async (id) => commit(get().types.filter((t) => t.id !== id)),

    importTypes: async (incoming, mode) => {
      if (mode === 'replace') return commit(incoming)
      const result = mergeActivities(get().types, incoming)
      if (result.changed.length === 0) return true
      return commit(toCustomTypes(result.activities))
    },
  }
})

if (channel) {
  const onMessage = () => void useTypeStore.getState().reload()
  channel.addEventListener('message', onMessage)
  import.meta.hot?.dispose(() => {
    channel.removeEventListener('message', onMessage)
    channel.close()
  })
}
