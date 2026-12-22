import { Suspense, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Badge, TabBar } from 'antd-mobile'
import TypeSelectorPopup from '../components/TypeSelectorPopup'
import PageErrorBoundary from '../components/PageErrorBoundary'
import DemoDataNotice from '../components/DemoDataNotice'
import { useBackupReminder } from '../hooks/useBackupReminder'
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
 * 需要备份时「我的」Tab 显示小红点（提醒卡片在「我的」页）。
 */
export default function AppLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [typeSelectorVisible, setTypeSelectorVisible] = useState(false)
  const needsBackup = useBackupReminder() !== null

  const active = TABS.find((t) => t.path === pathname)?.name ?? ''

  const handleTabChange = (name: string) => {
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

      <nav className="app-tabbar" aria-label="主导航">
        {/* 受控：高亮始终跟随当前路由；点击「记录」只弹窗，不改变高亮 */}
        <TabBar activeKey={active} onChange={handleTabChange}>
          {TABS.map((t) => (
            <TabBar.Item
              key={t.name}
              icon={t.icon}
              title={t.label}
              badge={t.name === 'profile' && needsBackup ? Badge.dot : undefined}
              className={t.path === null ? 'tabbar-add' : undefined}
            />
          ))}
        </TabBar>
      </nav>

      <TypeSelectorPopup
        visible={typeSelectorVisible}
        onSelect={handleTypeSelect}
        onClose={() => setTypeSelectorVisible(false)}
      />
    </div>
  )
}
