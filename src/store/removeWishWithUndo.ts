import { toast } from '../utils/toast'
import { showUndo } from '../utils/undo'
import { useWishStore } from './useWishStore'

/** 从想去清单删除一项并显示「撤销」提示条；写入失败返回 false（store 已提示原因） */
export async function removeWishWithUndo(id: string): Promise<boolean> {
  const removed = await useWishStore.getState().removeWish(id)
  if (!removed) return false
  showUndo(`已从想去清单删除「${removed.title}」`, {
    onUndo: () => {
      void useWishStore
        .getState()
        .restoreWish(removed)
        .then((ok) => ok && toast.success('已恢复', 1200))
    },
  })
  return true
}
