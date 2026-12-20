import { create } from 'zustand'
import { toast } from '../utils/toast'
import type { Activity, ActivityFormData, ActivityType } from '../types'
import { isDemoActivity, MOCK_ACTIVITIES } from '../data/mockData'
import { mergeActivities, type ImportMode } from '../utils/backup'
import {
  isInitialized,
  isQuotaError,
  loadActivities,
  replaceActivities,
  saveActivities,
  withDefaults,
} from './db'
import { clearLegacyStore, readLegacyStore } from './legacy'
import { forgetPhotos } from './photos'
import { createId } from '../utils/id'
import { externalizePhotos, storedPhotoIds } from '../utils/photoRef'

type LoadStatus = 'loading' | 'ready' | 'error'

interface ActivityStore {
  activities: Activity[]
  /** 首次从 IndexedDB 加载的状态；App 在 ready 之前不渲染页面 */
  status: LoadStatus
  /** 首次加载（可重复调用，只执行一次） */
  init: () => Promise<void>
  /** 从存储重新读取（其它标签页修改后同步、下拉刷新） */
  reload: () => Promise<void>
  /** 把某类型的记录全部改为另一类型（删除自定义类型时用）；返回改动条数，失败返回 null */
  retypeActivities: (from: string, to: ActivityType) => Promise<number | null>
  /** 新增记录，返回新 id；写入失败返回 null */
  addActivity: (data: ActivityFormData) => Promise<string | null>
  /** 更新记录；写入失败或记录不存在返回 false */
  updateActivity: (id: string, data: Partial<ActivityFormData>) => Promise<boolean>
  /**
   * 删除记录，返回被删除的记录（用于撤销）；写入失败或记录不存在返回 null。
   * 照片暂不删除：撤销时要原样恢复，撤销期限过后再调用 purgeDeletedPhotos。
   */
  deleteActivity: (id: string) => Promise<Activity | null>
  /** 撤销删除：把记录原样写回；写入失败返回 false */
  restoreActivity: (activity: Activity) => Promise<boolean>
  /** 撤销期限已过：删除这条记录的照片（记录已被恢复或照片仍被引用时保留） */
  purgeDeletedPhotos: (activity: Activity) => Promise<void>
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

/** 跨标签页同步：本页写入成功后广播，其它标签页收到后重新读取 */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ji-yi-sync') : null

/**
 * 执行一次写入：成功后通知其它标签页；失败时提示用户并返回 false。
 * 所有写操作都是「先写存储、成功后再改内存」，失败时界面与存储保持一致，无需回滚。
 */
async function write(op: () => Promise<void>, removedPhotos: readonly string[] = []): Promise<boolean> {
  try {
    await op()
    forgetPhotos(removedPhotos)
    channel?.postMessage('changed')
    return true
  } catch (err) {
    console.error('[store] 写入失败', err)
    toast.fail(
      isQuotaError(err)
        ? '存储空间不足，本次修改未能保存。\n请删除部分照片或导出数据后重试'
        : '保存失败，请重试',
      3000,
    )
    return false
  }
}

/**
 * 首次打开时的初始数据：优先迁移旧版 localStorage 中的记录，否则写入演示数据。
 * 已初始化过（哪怕用户删光了记录）则直接读取，不会再写入演示数据。
 */
async function loadInitial(): Promise<Activity[]> {
  if (await isInitialized()) return loadActivities()

  const legacy = readLegacyStore()?.map(withDefaults) ?? null
  // 旧版记录内联着 dataURL 照片：转存到照片库
  const { activities: initial, photos } = externalizePhotos(legacy ?? MOCK_ACTIVITIES)
  await replaceActivities(initial, { putPhotos: photos })
  // 已安全写入 IndexedDB 后再清理旧数据，释放 localStorage 空间
  if (legacy) clearLegacyStore()
  return initial
}

/** list 中不在 keep 里的元素 */
const without = (list: readonly string[], keep: readonly string[]) => {
  const set = new Set(keep)
  return list.filter((x) => !set.has(x))
}

let initPromise: Promise<void> | null = null

export const useActivityStore = create<ActivityStore>()((set, get) => ({
  activities: [],
  status: 'loading',

  init: () => {
    initPromise ??= (async () => {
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

  retypeActivities: async (from, to) => {
    const now = Date.now()
    const changed = get()
      .activities.filter((a) => a.type === from)
      .map((a) => ({ ...a, type: to, updatedAt: now }))
    if (changed.length === 0) return 0
    if (!(await write(() => saveActivities({ put: changed })))) return null
    const byId = new Map(changed.map((a) => [a.id, a]))
    set((s) => ({ activities: s.activities.map((a) => byId.get(a.id) ?? a) }))
    return changed.length
  },

  addActivity: async (data) => {
    const now = Date.now()
    const activity: Activity = { ...data, id: createId(), createdAt: now, updatedAt: now }
    if (!(await write(() => saveActivities({ put: [activity] })))) return null
    set((s) => ({ activities: [activity, ...s.activities] }))
    return activity.id
  },

  updateActivity: async (id, data) => {
    const old = get().activities.find((a) => a.id === id)
    if (!old) return false
    const next: Activity = { ...old, ...data, updatedAt: Date.now() }
    // 编辑时移除的照片一并删除
    const removePhotos = without(storedPhotoIds([old]), next.photos)
    if (!(await write(() => saveActivities({ put: [next], removePhotos }), removePhotos))) return false
    set((s) => ({ activities: s.activities.map((a) => (a.id === id ? next : a)) }))
    return true
  },

  deleteActivity: async (id) => {
    const removed = get().activities.find((a) => a.id === id)
    if (!removed) return null
    if (!(await write(() => saveActivities({ remove: [id] })))) return null
    set((s) => ({ activities: s.activities.filter((a) => a.id !== id) }))
    return removed
  },

  restoreActivity: async (activity) => {
    if (!(await write(() => saveActivities({ put: [activity] })))) return false
    set((s) => ({ activities: [activity, ...s.activities.filter((a) => a.id !== activity.id)] }))
    return true
  },

  purgeDeletedPhotos: async (activity) => {
    const { activities } = get()
    if (activities.some((a) => a.id === activity.id)) return
    const removePhotos = without(storedPhotoIds([activity]), storedPhotoIds(activities))
    if (removePhotos.length === 0) return
    try {
      await saveActivities({ removePhotos })
      forgetPhotos(removePhotos)
    } catch (err) {
      // 不打扰用户：没删掉的照片不再被引用，下次启动时会被清理
      console.warn('[store] 删除照片失败', err)
    }
  },

  clearDemoData: async () => {
    const ids = get().activities.filter(isDemoActivity).map((a) => a.id)
    if (ids.length === 0) return true
    if (!(await write(() => saveActivities({ remove: ids })))) return false
    set((s) => ({ activities: s.activities.filter((a) => !isDemoActivity(a)) }))
    return true
  },

  importActivities: async (incoming, mode) => {
    // 备份中的照片是内联 dataURL，写入前转存到照片库
    if (mode === 'replace') {
      const { activities, photos } = externalizePhotos(incoming)
      const removePhotos = without(storedPhotoIds(get().activities), storedPhotoIds(activities))
      if (!(await write(() => replaceActivities(activities, { putPhotos: photos, removePhotos }), removePhotos))) {
        return null
      }
      set({ activities })
      return { added: activities.length, updated: 0 }
    }
    const current = get().activities
    const result = mergeActivities(current, incoming)
    // 只转存真正要写入的记录：重复导入同一份备份不会产生多余的照片
    const { activities: changed, photos } = externalizePhotos(result.changed)
    // 被更新的记录：旧版本引用的照片一并删除
    const changedIds = new Set(changed.map((a) => a.id))
    const removePhotos = without(
      storedPhotoIds(current.filter((a) => changedIds.has(a.id))),
      storedPhotoIds(changed),
    )
    if (!(await write(() => saveActivities({ put: changed, putPhotos: photos, removePhotos }), removePhotos))) {
      return null
    }
    // 写入期间若有其它修改，以存储中的最新数据为准
    set({ activities: mergeActivities(get().activities, changed).activities })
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
