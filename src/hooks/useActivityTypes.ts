import { getActivityTypes } from '../constants/activityTypes'
import { useTypeStore } from '../store/useTypeStore'

/** 当前所有活动类型（内置 + 自定义）；自定义类型变化时组件重新渲染 */
export function useActivityTypes() {
  useTypeStore((s) => s.types)
  return getActivityTypes()
}
