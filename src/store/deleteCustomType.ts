import { useActivityStore } from './useActivityStore'
import { useTypeStore } from './useTypeStore'
import { useWishStore } from './useWishStore'

/** 用到某类型的记录数与想去清单项数（删除前提示用） */
export function countTypeUsage(id: string) {
  return {
    activities: useActivityStore.getState().activities.filter((a) => a.type === id).length,
    wishes: useWishStore.getState().wishes.filter((w) => w.type === id).length,
  }
}

/**
 * 删除自定义类型：先把用到它的记录与想去清单改归「其他」，全部成功后再删除类型
 * （中途失败时类型仍在，已改归的记录显示为「其他」，不会出现指向不存在类型的数据）。
 * 返回是否删除成功；失败时 store 已提示原因。
 */
export async function deleteCustomType(id: string): Promise<boolean> {
  if ((await useActivityStore.getState().retypeActivities(id, 'other')) === null) return false
  if (!(await useWishStore.getState().retypeWishes(id, 'other'))) return false
  return useTypeStore.getState().removeType(id)
}
