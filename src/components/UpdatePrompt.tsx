import { Button } from 'antd-mobile'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** 主屏幕打开的应用可能几天都不重新加载：每小时、以及每次回到前台时检查一次新版本 */
const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000

/**
 * PWA 新版本提示
 *
 * Service Worker 发现新版本后不自动刷新（表单页可能有未保存的输入），而是在底部浮出提示条，
 * 由用户点「更新」再切换并刷新；点「稍后」则在所有页面关闭后下次打开时自动生效。
 * 记录数据在 IndexedDB 中，更新不会影响已保存的内容。
 */
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine && !registration.installing) void registration.update().catch(() => {})
      }
      window.setInterval(check, UPDATE_CHECK_INTERVAL)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })

  if (!needRefresh) return null

  return (
    <div className="update-prompt" role="status">
      <div className="update-prompt__text">
        <strong>迹忆有新版本</strong>
        <span>更新会刷新页面，正在编辑的内容请先保存</span>
      </div>
      <Button size="mini" fill="none" onClick={() => setNeedRefresh(false)}>
        稍后
      </Button>
      <Button size="mini" color="primary" shape="rounded" onClick={() => void updateServiceWorker(true)}>
        更新
      </Button>
    </div>
  )
}
