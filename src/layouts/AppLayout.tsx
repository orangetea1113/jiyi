import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Tabbar } from 'react-vant'
import TypeSelectorPopup from '../components/TypeSelectorPopup'
import type { ActivityType } from '../types'

const TAB_PATHS: Record<string, string> = {
  home: '/',
  map: '/map',
  profile: '/profile',
}

/**
 * 应用布局壳（底部 4 Tab 导航）
 *
 * Tab 1 🏠时间线 → /
 * Tab 2 📍足迹地图 → /map
 * Tab 3 ✏️快速记录 → 弹出类型选择器（不驻留高亮），选完跳 /activities/new?type=xxx
 * Tab 4 📊我的 → /profile
 */
export default function AppLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [typeSelectorVisible, setTypeSelectorVisible] = useState(false)

  // 由当前路径推导 Tab 选中态（"add" 永不高亮）
  let active = ''
  if (pathname === '/') {
    active = 'home'
  } else if (pathname.startsWith('/map')) {
    active = 'map'
  } else if (pathname.startsWith('/profile')) {
    active = 'profile'
  }

  const go = (name: string) => {
    if (name === 'add') {
      // 不跳转，弹出类型选择器
      setTypeSelectorVisible(true)
      return
    }
    const path = TAB_PATHS[name]
    if (path) navigate(path)
  }

  const handleTypeSelect = (type: ActivityType) => {
    navigate(`/activities/new?type=${type}`)
  }

  return (
    <div className="app-shell">
      <main className="app-main">
        <Outlet />
      </main>

      <div className="app-tabbar">
        <Tabbar
          value={active}
          fixed={false}
          border={false}
          activeColor="#ee0a24"
          onChange={(name) => go(String(name))}
        >
          <Tabbar.Item name="home" icon="🏠">
            时间线
          </Tabbar.Item>
          <Tabbar.Item name="map" icon="📍">
            足迹
          </Tabbar.Item>
          <Tabbar.Item name="add" icon="✏️" className="tabbar-add">
            记录
          </Tabbar.Item>
          <Tabbar.Item name="profile" icon="📊">
            我的
          </Tabbar.Item>
        </Tabbar>
      </div>

      {/* 类型选择弹窗 */}
      <TypeSelectorPopup
        visible={typeSelectorVisible}
        onSelect={handleTypeSelect}
        onClose={() => setTypeSelectorVisible(false)}
      />
    </div>
  )
}
