import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { Toast } from 'react-vant'
import type { Activity, ActivityFormData } from '../types'
import { MOCK_ACTIVITIES } from '../data/mockData'
import { mergeActivities, type ImportMode } from '../utils/backup'

const STORAGE_KEY = 'ji-yi-store'
const STORE_VERSION = 2

interface ActivityStore {
  activities: Activity[]
  /** 新增记录，返回新 id；持久化失败时回滚并返回 null */
  addActivity: (data: ActivityFormData) => string | null
  /** 更新记录；持久化失败时回滚并返回 false */
  updateActivity: (id: string, data: Partial<ActivityFormData>) => boolean
  /** 删除记录；持久化失败时回滚并返回 false */
  deleteActivity: (id: string) => boolean
  /**
   * 导入备份（记录需已通过 parseBackup 校验）。
   * 持久化失败时回滚并返回 null；成功返回新增 / 更新条数（覆盖模式下 updated 恒为 0）。
   */
  importActivities: (
    incoming: Activity[],
    mode: ImportMode,
  ) => { added: number; updated: number } | null
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

/** 最近一次持久化写入是否失败（persist 中间件在 set() 内同步写入，set 之后即可读取） */
let lastWriteFailed = false

/**
 * localStorage 包装：写入失败（配额已满 / 隐私模式）时提示用户，
 * 而不是让异常被 persist 中间件吞掉、数据静默丢失。
 */
const safeLocalStorage: StateStorage = {
  getItem: (name) => localStorage.getItem(name),
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value)
      lastWriteFailed = false
    } catch (err) {
      lastWriteFailed = true
      console.error('[store] 持久化失败', err)
      Toast.fail({ message: '存储空间不足，本次修改未能保存。\n请删除部分照片或导出数据后重试', duration: 3000 })
    }
  },
  removeItem: (name) => localStorage.removeItem(name),
}

/**
 * 旧版本数据迁移：保留用户自己的记录，只补齐新增字段。
 * （旧实现在每次升级版本时都直接用 Mock 覆盖，会清空用户数据）
 */
function migrate(persisted: unknown, version: number): Pick<ActivityStore, 'activities'> {
  const old = (persisted as { activities?: Partial<Activity>[] } | null)?.activities
  if (!Array.isArray(old)) return { activities: MOCK_ACTIVITIES }

  if (version < 2) {
    // v2 新增 province/city，并扩充了多城市 Mock：用户记录补字段，旧 Mock 换成新版
    const userRecords = old
      .filter((a) => !String(a.id ?? '').startsWith('mock-'))
      .map((a) => ({ ...a, province: a.province ?? null, city: a.city ?? null }) as Activity)
    return { activities: [...userRecords, ...MOCK_ACTIVITIES] }
  }
  return { activities: old as Activity[] }
}

export const useActivityStore = create<ActivityStore>()(
  persist(
    (set, get) => {
      /**
       * 修改记录并确认已写入存储；写入失败则回滚内存状态，
       * 避免界面显示「已保存」而刷新后数据消失。
       */
      const commit = (update: (prev: Activity[]) => Activity[]): boolean => {
        const prev = get().activities
        lastWriteFailed = false
        set({ activities: update(prev) })
        if (!lastWriteFailed) return true
        set({ activities: prev })
        return false
      }

      return {
        activities: MOCK_ACTIVITIES,

        addActivity: (data) => {
          const now = Date.now()
          const id = createId()
          const activity: Activity = { ...data, id, createdAt: now, updatedAt: now }
          return commit((list) => [activity, ...list]) ? id : null
        },

        updateActivity: (id, data) =>
          commit((list) =>
            list.map((a) => (a.id === id ? { ...a, ...data, updatedAt: Date.now() } : a)),
          ),

        deleteActivity: (id) => commit((list) => list.filter((a) => a.id !== id)),

        importActivities: (incoming, mode) => {
          if (mode === 'replace') {
            return commit(() => incoming) ? { added: incoming.length, updated: 0 } : null
          }
          const result = mergeActivities(get().activities, incoming)
          return commit(() => result.activities)
            ? { added: result.added, updated: result.updated }
            : null
        },
      }
    },
    {
      name: STORAGE_KEY,
      version: STORE_VERSION,
      storage: createJSONStorage(() => safeLocalStorage),
      migrate: (persisted, version) => migrate(persisted, version) as ActivityStore,
      // 只持久化数据，不持久化方法
      partialize: (state) => ({ activities: state.activities }),
    },
  ),
)

/** 按 id 订阅单条记录 */
export const useActivity = (id: string | undefined) =>
  useActivityStore((s) => (id ? s.activities.find((a) => a.id === id) : undefined))

/**
 * 跨标签页同步：其它标签页写入同一 key 时，从 localStorage 重新水合。
 * 走 persist.rehydrate() 而不是手动 setState，可复用版本校验与迁移逻辑。
 */
if (typeof window !== 'undefined') {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) void useActivityStore.persist.rehydrate()
  }
  window.addEventListener('storage', onStorage)
  import.meta.hot?.dispose(() => window.removeEventListener('storage', onStorage))
}
