import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Activity, ActivityFormData } from '../types'
import { uuid } from '../constants/activityTypes'
import { MOCK_ACTIVITIES } from '../data/mockData'

interface ActivityStore {
  activities: Activity[]
  /** 新增记录 */
  addActivity: (data: ActivityFormData) => string
  /** 更新记录 */
  updateActivity: (id: string, data: Partial<ActivityFormData>) => void
  /** 删除记录 */
  deleteActivity: (id: string) => void
  /** 按 id 获取单条记录 */
  getById: (id: string) => Activity | undefined
  /** 重置为 Mock 数据（调试用） */
  resetToMock: () => void
}

export const useActivityStore = create<ActivityStore>()(
  persist(
    (set, get) => ({
      activities: MOCK_ACTIVITIES,

      addActivity: (data) => {
        const now = Date.now()
        const id = uuid()
        const activity: Activity = {
          ...data,
          id,
          createdAt: now,
          updatedAt: now,
        }
        set((state) => ({ activities: [activity, ...state.activities] }))
        return id
      },

      updateActivity: (id, data) => {
        set((state) => ({
          activities: state.activities.map((a) =>
            a.id === id ? { ...a, ...data, updatedAt: Date.now() } : a,
          ),
        }))
      },

      deleteActivity: (id) => {
        set((state) => ({
          activities: state.activities.filter((a) => a.id !== id),
        }))
      },

      getById: (id) => get().activities.find((a) => a.id === id),

      resetToMock: () => set({ activities: MOCK_ACTIVITIES }),
    }),
    {
      name: 'ji-yi-store',
      version: 2,
      // v2 新增 province/city 字段并扩充多城市 Mock 数据，旧数据重播种
      migrate: () =>
        ({ activities: MOCK_ACTIVITIES }) as unknown as ActivityStore,
      // 只持久化 activities 数据
      partialize: (state) => ({ activities: state.activities }),
    },
  ),
)

/**
 * 跨浏览器标签页同步
 * Zustand persist 默认不监听其他标签页对 localStorage 的修改。
 * 当用户在一个标签页增删改活动后，其它标签页需要刷新才能看到新数据。
 * 这里监听 storage 事件：其它标签页写入 ji-yi-store 时，自动同步到本标签页 store，
 * 订阅组件（首页列表/日历、我的、列表页等）随之 re-render，无需手动刷新。
 */
const onStorageSync = (event: StorageEvent) => {
  if (event.key === 'ji-yi-store' && event.newValue) {
    try {
      const parsed = JSON.parse(event.newValue) as { state?: { activities?: Activity[] } }
      if (parsed.state?.activities) {
        useActivityStore.setState({ activities: parsed.state.activities })
      }
    } catch {
      // 忽略非法 JSON（如其它扩展写入的同名 key）
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', onStorageSync)
  // HMR 时移除旧监听器，避免开发期叠加重复监听
  if (import.meta.hot) {
    import.meta.hot.dispose(() => window.removeEventListener('storage', onStorageSync))
  }
}
