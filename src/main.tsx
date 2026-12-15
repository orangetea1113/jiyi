import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { unstableSetRender } from 'antd-mobile'
import './index.css'
import App from './App.tsx'
import UpdatePrompt from './components/UpdatePrompt'
import { useActivityStore } from './store/useActivityStore'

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
void useActivityStore.getState().init()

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
  </StrictMode>,
)
