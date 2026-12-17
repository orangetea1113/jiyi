import { toast } from '../utils/toast'
import { showUndo } from '../utils/undo'
import { useActivityStore } from './useActivityStore'

/**
 * 删除一条记录并显示「撤销」提示条（首页卡片左滑、详情页删除共用）。
 * 撤销则原样恢复记录；提示过期后才删除照片。写入失败返回 false（store 已提示原因）。
 */
export async function deleteWithUndo(id: string): Promise<boolean> {
  const removed = await useActivityStore.getState().deleteActivity(id)
  if (!removed) return false

  showUndo(`已删除「${removed.title}」`, {
    onUndo: () => {
      void useActivityStore
        .getState()
        .restoreActivity(removed)
        .then((ok) => ok && toast.success('已恢复', 1200))
    },
    onExpire: () => void useActivityStore.getState().purgeDeletedPhotos(removed),
  })
  return true
}
