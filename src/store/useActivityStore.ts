import { create } from 'zustand'
import { Toast } from 'react-vant'
import type { Activity, ActivityFormData } from '../types'
import { isDemoActivity, MOCK_ACTIVITIES } from '../data/mockData'
import { mergeActivities, type ImportMode } from '../utils/backup'
import {
  isInitialized,
  isQuotaError,
  loadActivities,
  replaceActivities,
  saveActivities,
} from './db'
import { clearLegacyStore, readLegacyStore } from './legacy'

type LoadStatus = 'loading' | 'ready' | 'error'

interface ActivityStore {
  activities: Activity[]
  /** 首次从 IndexedDB 加载的状态；App 在 ready 之前不渲染页面 */
  status: LoadStatus
  /** 首次加载（可重复调用，只执行一次） */
  init: () => Promise<void>
  /** 从存储重新读取（其它标签页修改后同步、下拉刷新） */
  reload: () => Promise<void>
  /** 新增记录，返回新 id；写入失败返回 null */
  addActivity: (data: ActivityFormData) => Promise<string | null>
  /** 更新记录；写入失败或记录不存在返回 false */
  updateActivity: (id: string, data: Partial<ActivityFormData>) => Promise<boolean>
  /** 删除记录；写入失败返回 false */
  deleteActivity: (id: string) => Promise<boolean>
  /** 清除全部示例记录；写入失败返回 false */
  clearDemoData: () => Promise<boolean>
  /**
   * 导入备份（记录需已通过 parseBackup 校验）。
   * 写入失败返回 null；成功返回新增 / 更新条数（覆盖模式下 updated 恒为 0）。
   */
  importActivities: (
    incoming: Activity[],
    mode: ImportMode,
  ) => Promise<{ added: number; updated: number } | null>
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

/** 跨标签页同步：本页写入成功后广播，其它标签页收到后重新读取 */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ji-yi-sync') : null

/**
 * 执行一次写入：成功后通知其它标签页；失败时提示用户并返回 false。
 * 所有写操作都是「先写存储、成功后再改内存」，失败时界面与存储保持一致，无需回滚。
 */
async function write(op: () => Promise<void>): Promise<boolean> {
  try {
    await op()
    channel?.postMessage('changed')
    return true
  } catch (err) {
    console.error('[store] 写入失败', err)
    Toast.fail({
      message: isQuotaError(err)
        ? '存储空间不足，本次修改未能保存。\n请删除部分照片或导出数据后重试'
        : '保存失败，请重试',
      duration: 3000,
    })
    return false
  }
}

/**
 * 首次打开时的初始数据：优先迁移旧版 localStorage 中的记录，否则写入演示数据。
 * 已初始化过（哪怕用户删光了记录）则直接读取，不会再写入演示数据。
 */
async function loadInitial(): Promise<Activity[]> {
  if (await isInitialized()) return loadActivities()

  const legacy = readLegacyStore()
  const initial = legacy ?? MOCK_ACTIVITIES
  await replaceActivities(initial)
  // 已安全写入 IndexedDB 后再清理旧数据，释放 localStorage 空间
  if (legacy) clearLegacyStore()
  return initial
}

let initPromise: Promise<void> | null = null

export const useActivityStore = create<ActivityStore>()((set, get) => ({
  activities: [],
  status: 'loading',

  init: () => {
    initPromise ??= (async () => {
      // 尽量申请持久化存储，降低浏览器在空间紧张时自动清理数据的概率
      void navigator.storage?.persist?.().catch(() => {})
      try {
        set({ activities: await loadInitial(), status: 'ready' })
      } catch (err) {
        console.error('[store] 加载失败', err)
        set({ status: 'error' })
      }
    })()
    return initPromise
  },

  reload: async () => {
    if (get().status !== 'ready') return
    try {
      set({ activities: await loadActivities() })
    } catch (err) {
      console.error('[store] 重新读取失败', err)
    }
  },

  addActivity: async (data) => {
    const now = Date.now()
    const activity: Activity = { ...data, id: createId(), createdAt: now, updatedAt: now }
    if (!(await write(() => saveActivities([activity])))) return null
    set((s) => ({ activities: [activity, ...s.activities] }))
    return activity.id
  },

  updateActivity: async (id, data) => {
    const old = get().activities.find((a) => a.id === id)
    if (!old) return false
    const next: Activity = { ...old, ...data, updatedAt: Date.now() }
    if (!(await write(() => saveActivities([next])))) return false
    set((s) => ({ activities: s.activities.map((a) => (a.id === id ? next : a)) }))
    return true
  },

  deleteActivity: async (id) => {
    if (!(await write(() => saveActivities([], [id])))) return false
    set((s) => ({ activities: s.activities.filter((a) => a.id !== id) }))
    return true
  },

  clearDemoData: async () => {
    const ids = get().activities.filter(isDemoActivity).map((a) => a.id)
    if (ids.length === 0) return true
    if (!(await write(() => saveActivities([], ids)))) return false
    set((s) => ({ activities: s.activities.filter((a) => !isDemoActivity(a)) }))
    return true
  },

  importActivities: async (incoming, mode) => {
    if (mode === 'replace') {
      if (!(await write(() => replaceActivities(incoming)))) return null
      set({ activities: incoming })
      return { added: incoming.length, updated: 0 }
    }
    const result = mergeActivities(get().activities, incoming)
    if (!(await write(() => saveActivities(result.changed)))) return null
    // 写入期间若有其它修改，以存储中的最新数据为准
    set({ activities: mergeActivities(get().activities, result.changed).activities })
    return { added: result.added, updated: result.updated }
  },
}))

/** 按 id 订阅单条记录 */
export const useActivity = (id: string | undefined) =>
  useActivityStore((s) => (id ? s.activities.find((a) => a.id === id) : undefined))

if (channel) {
  const onMessage = () => void useActivityStore.getState().reload()
  channel.addEventListener('message', onMessage)
  import.meta.hot?.dispose(() => {
    channel.removeEventListener('message', onMessage)
    channel.close()
  })
}
