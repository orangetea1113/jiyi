import { Suspense, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Tabbar } from 'react-vant'
import TypeSelectorPopup from '../components/TypeSelectorPopup'
import PageErrorBoundary from '../components/PageErrorBoundary'
import DemoDataNotice from '../components/DemoDataNotice'
import { PRIMARY_COLOR } from '../constants/activityTypes'
import type { ActivityType } from '../types'

const TABS = [
  { name: 'home', path: '/', icon: '🏠', label: '时间线' },
  { name: 'map', path: '/map', icon: '📍', label: '足迹' },
  { name: 'add', path: null, icon: '✏️', label: '记录' },
  { name: 'profile', path: '/profile', icon: '📊', label: '我的' },
] as const

/**
 * 应用布局壳（底部 4 Tab 导航）
 *
 * 「记录」Tab 不对应路由：点击弹出类型选择器，选完跳 /activities/new?type=xxx
 * 页面区域包了错误边界（按路由重置）和 Suspense（懒加载页面占位），
 * 单个页面崩溃不会连带底部导航一起消失。
 * 顶部的示例数据提示条固定在滚动区域之外，示例记录清空后自动消失。
 */
export default function AppLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [typeSelectorVisible, setTypeSelectorVisible] = useState(false)

  const active = TABS.find((t) => t.path === pathname)?.name ?? ''

  const handleTabChange = (name: string | number) => {
    const tab = TABS.find((t) => t.name === name)
    if (!tab) return
    if (tab.path === null) setTypeSelectorVisible(true)
    else if (tab.path !== pathname) navigate(tab.path)
  }

  const handleTypeSelect = (type: ActivityType) => {
    navigate(`/activities/new?type=${type}`)
  }

  return (
    <div className="app-shell">
      <DemoDataNotice />
      <main className="app-main">
        <PageErrorBoundary key={pathname}>
          <Suspense fallback={<div className="page-loading">加载中...</div>}>
            <Outlet />
          </Suspense>
        </PageErrorBoundary>
      </main>

      <div className="app-tabbar">
        <Tabbar
          value={active}
          fixed={false}
          border={false}
          activeColor={PRIMARY_COLOR}
          onChange={handleTabChange}
        >
          {TABS.map((t) => (
            <Tabbar.Item
              key={t.name}
              name={t.name}
              icon={t.icon}
              className={t.path === null ? 'tabbar-add' : undefined}
            >
              {t.label}
            </Tabbar.Item>
          ))}
        </Tabbar>
      </div>

      <TypeSelectorPopup
        visible={typeSelectorVisible}
        onSelect={handleTypeSelect}
        onClose={() => setTypeSelectorVisible(false)}
      />
    </div>
  )
}
