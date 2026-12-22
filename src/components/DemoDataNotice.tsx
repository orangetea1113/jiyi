import { useState } from 'react'
import { toast } from '../utils/toast'
import { useActivityStore } from '../store/useActivityStore'
import { isDemoActivity } from '../data/mockData'
import { confirmDanger } from '../utils/dialog'

/**
 * 示例数据提示条（Tab 页顶部）
 *
 * 首次打开时写入的示例记录会参与统计和足迹地图，这里明确告知并提供一键清除；
 * 关闭后本次会话内不再显示，示例记录清空后自动消失。
 */
export default function DemoDataNotice() {
  const demoCount = useActivityStore((s) => s.activities.filter(isDemoActivity).length)
  const clearDemoData = useActivityStore((s) => s.clearDemoData)
  const [dismissed, setDismissed] = useState(false)

  if (demoCount === 0 || dismissed) return null

  const handleClear = async () => {
    const ok = await confirmDanger({
      title: '清除示例数据？',
      message: `将删除 ${demoCount} 条示例记录，你自己添加的记录不受影响`,
      confirmText: '清除',
    })
    if (ok && (await clearDemoData())) toast.success('已清除示例数据', 1200)
  }

  return (
    <aside className="demo-notice" aria-label="示例数据提示">
      <span className="demo-notice__text">当前包含 {demoCount} 条示例记录，方便体验功能</span>
      <button className="demo-notice__clear" onClick={handleClear}>
        清除
      </button>
      <button className="demo-notice__close" aria-label="暂时隐藏" onClick={() => setDismissed(true)}>
        ×
      </button>
    </aside>
  )
}
