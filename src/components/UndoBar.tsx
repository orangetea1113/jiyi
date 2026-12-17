import { useSyncExternalStore } from 'react'
import { getUndo, subscribeUndo, undo } from '../utils/undo'

/**
 * 底部撤销提示条（如「已删除「xxx」 撤销」），状态见 utils/undo。
 * 放在路由之外：删除后跳转页面（如详情页删除后回到首页）时提示条仍在。
 */
export default function UndoBar() {
  const item = useSyncExternalStore(subscribeUndo, getUndo)
  if (!item) return null

  return (
    // key：连续删除时重新播放入场动画
    <div key={item.id} className="undo-bar" role="status">
      <span className="undo-bar__text">{item.message}</span>
      <button type="button" className="undo-bar__action" onClick={undo}>
        撤销
      </button>
    </div>
  )
}
