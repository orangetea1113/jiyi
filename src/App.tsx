import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import PageErrorBoundary from './components/PageErrorBoundary'
import HomePage from './pages/HomePage'
import ActivityListPage from './pages/ActivityListPage'
import ActivityFormPage from './pages/ActivityFormPage'
import ActivityDetailPage from './pages/ActivityDetailPage'
import ProfilePage from './pages/ProfilePage'
import PrivacyPage from './pages/PrivacyPage'

// 足迹地图页懒加载：ECharts（约 300KB）仅在进入 /map 时才下载
const MapPage = lazy(() => import('./pages/MapPage'))

/**
 * 路由表
 *
 * 带底部 TabBar 的页面（嵌套在 AppLayout 下）：
 *   /         时间线（默认首页）
 *   /map      足迹地图（懒加载）
 *   /profile  我的
 *
 * 全屏子页面（自带顶部导航与返回）：
 *   /activities            分类记录列表
 *   /activities/new        新建记录
 *   /activities/:id        记录详情
 *   /activities/:id/edit   编辑记录
 *   /privacy               隐私政策
 */
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/map"
            element={
              <PageErrorBoundary>
                <Suspense fallback={<div className="page-loading">🗺️ 加载中...</div>}>
                  <MapPage />
                </Suspense>
              </PageErrorBoundary>
            }
          />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route path="/activities" element={<ActivityListPage />} />
        <Route path="/activities/new" element={<ActivityFormPage />} />
        <Route path="/activities/:id" element={<ActivityDetailPage />} />
        <Route path="/activities/:id/edit" element={<ActivityFormPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
