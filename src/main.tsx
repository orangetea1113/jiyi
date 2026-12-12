import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { unstableSetRender } from 'antd-mobile'
import 'react-vant/bundle/index.css'
import './index.css'
import App from './App.tsx'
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
