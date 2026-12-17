import { useMemo, useSyncExternalStore } from 'react'
import { useActivityStore } from '../store/useActivityStore'
import { getBackupReminder, getBackupState, subscribeBackupState } from '../utils/backupReminder'

/** 备份状态（上次备份时间、稍后提醒），导出或其它标签页修改后自动更新 */
export const useBackupState = () => useSyncExternalStore(subscribeBackupState, getBackupState)

/** 当前是否需要提醒备份（「我的」页提醒卡片、底部 Tab 小红点共用） */
export function useBackupReminder() {
  const activities = useActivityStore((s) => s.activities)
  const state = useBackupState()
  return useMemo(() => getBackupReminder(activities, state), [activities, state])
}
