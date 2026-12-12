import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'react-vant/bundle/index.css'
import './index.css'
import App from './App.tsx'
import { useActivityStore } from './store/useActivityStore'

// 尽早开始从 IndexedDB 加载数据，与首屏渲染并行
void useActivityStore.getState().init()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
