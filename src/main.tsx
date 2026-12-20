import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { unstableSetRender } from 'antd-mobile'
import './index.css'
import App from './App.tsx'
import UpdatePrompt from './components/UpdatePrompt'
import UndoBar from './components/UndoBar'
import { useActivityStore } from './store/useActivityStore'
import { useWishStore } from './store/useWishStore'
import { useTypeStore } from './store/useTypeStore'
import { cleanupOrphanPhotos } from './store/photos'
import { loadDraft } from './utils/draft'
import { initTheme } from './utils/theme'

// 应用外观（index.html 已预先设置一次），并开始监听系统深浅色切换
initTheme()

/**
 * antd-mobile 的命令式弹层（Toast / Dialog 等）默认用 ReactDOM.render 挂载，React 19 已移除该 API。
 * 按官方 React 19 兼容方案改用 createRoot：https://mobile.ant.design/guide/v5-for-19
 */
unstableSetRender((node, container) => {
  const el = container as Element & { _reactRoot?: Root }
  el._reactRoot ??= createRoot(container)
  const root = el._reactRoot
  root.render(node)
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    root.unmount()
  }
})

// 尽早开始从 IndexedDB 加载数据，与首屏渲染并行
void useTypeStore.getState().init()
void useWishStore.getState().init()
void useActivityStore
  .getState()
  .init()
  .then(() => {
    // 首屏之后再清理没有被引用的照片（上传后放弃保存、编辑时移除的照片等）
    setTimeout(() => {
      void (async () => {
        const { status, activities } = useActivityStore.getState()
        if (status !== 'ready') return
        const draft = await loadDraft()
        await cleanupOrphanPhotos(activities, draft?.data.photos)
      })().catch((err: unknown) => console.warn('[photos] 清理照片失败', err))
    }, 3000)
  })

/**
 * 从主屏幕打开（已安装为 PWA）时申请持久化存储，避免浏览器在磁盘紧张时清掉 IndexedDB 里的记录。
 * 只在已安装时申请：普通网页里 Firefox 会为此弹出权限询问，打扰首次访问的用户。
 */
if (window.matchMedia('(display-mode: standalone)').matches) {
  void navigator.storage?.persist?.().catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {/* 放在 App 外：数据加载失败的错误页也能收到新版本（可能正是修复） */}
    <UpdatePrompt />
    <UndoBar />
  </StrictMode>,
)
