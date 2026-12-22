import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Button } from 'antd-mobile'
import { useActivityStore } from './store/useActivityStore'
import { useTypeStore } from './store/useTypeStore'
import AppLayout from './layouts/AppLayout'
import PageErrorBoundary from './components/PageErrorBoundary'
import HomePage from './pages/HomePage'
import ActivityListPage from './pages/ActivityListPage'
import ActivityFormPage from './pages/ActivityFormPage'
import ActivityDetailPage from './pages/ActivityDetailPage'
import ProfilePage from './pages/ProfilePage'
import PrivacyPage from './pages/PrivacyPage'
import SearchPage from './pages/SearchPage'
import WishListPage from './pages/WishListPage'
import WishFormPage from './pages/WishFormPage'
import TypeManagePage from './pages/TypeManagePage'

// 足迹地图页懒加载：d3 与地图数据仅在进入 /map 时才下载（Service Worker 会在后台预缓存，离线也能打开）
const MapPage = lazy(() => import('./pages/MapPage'))
// 年度回顾懒加载：只有从「我的」进入时才下载
const ReviewPage = lazy(() => import('./pages/ReviewPage'))

/**
 * 路由表
 *
 * 带底部 TabBar 的页面（嵌套在 AppLayout 下）：
 *   /         时间线（默认首页）
 *   /map      足迹地图（懒加载）
 *   /profile  我的
 *
 * 全屏子页面（自带顶部导航与返回）：
 *   /activities            分类记录列表（?type= / ?location= / ?companion= / ?tag=）
 *   /activities/new        新建记录（?type= / ?from= 再记一次 / ?wish= 想去清单里的一项去过了）
 *   /activities/:id        记录详情
 *   /activities/:id/edit   编辑记录
 *   /search                搜索记录（?q= / ?type=）
 *   /wishes                想去清单
 *   /wishes/new            添加想去
 *   /wishes/:id/edit       编辑想去
 *   /types                 活动类型管理（自定义类型）
 *   /review                年度回顾（?year=，懒加载）
 *   /privacy               隐私政策
 */
export default function App() {
  const activityStatus = useActivityStore((s) => s.status)
  // 自定义类型读取失败不阻塞（相关记录暂时显示为「其他」），只等它读完，避免记录先以「其他」闪一下
  const typesLoading = useTypeStore((s) => s.status === 'loading')
  const status = activityStatus === 'ready' && typesLoading ? 'loading' : activityStatus

  // 数据加载完成前不渲染页面：避免直接打开详情页时闪现「记录不存在」
  if (status === 'loading') return <div className="page-loading">加载中...</div>
  if (status === 'error') {
    return (
      <div className="error-fallback">
        <p>无法读取本地数据</p>
        <p className="error-fallback__sub">请确认浏览器未禁用网站数据存储（如部分隐私模式）</p>
        <Button color="danger" fill="outline" size="small" shape="rounded" onClick={() => window.location.reload()}>
          重新加载
        </Button>
      </div>
    )
  }

  return (
    // 部署在子路径（如 GitHub Pages 的 /jiyi/）时，路由都相对于 Vite 的 base
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <PageErrorBoundary>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          {/* 其余页面不带底部 Tab，同样放在 <main> 里（读屏可直接跳到主要内容） */}
          <Route element={<PageMain />}>
            <Route path="/activities" element={<ActivityListPage />} />
            <Route path="/activities/new" element={<ActivityFormPage />} />
            <Route path="/activities/:id" element={<ActivityDetailPage />} />
            <Route path="/activities/:id/edit" element={<ActivityFormPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/wishes" element={<WishListPage />} />
            <Route path="/wishes/new" element={<WishFormPage />} />
            <Route path="/wishes/:id/edit" element={<WishFormPage />} />
            <Route path="/types" element={<TypeManagePage />} />
            <Route
              path="/review"
              element={
                <Suspense fallback={<div className="page-loading">加载中...</div>}>
                  <ReviewPage />
                </Suspense>
              }
            />
            <Route path="/privacy" element={<PrivacyPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </PageErrorBoundary>
    </BrowserRouter>
  )
}

function PageMain() {
  return (
    <main className="page-main">
      <Outlet />
    </main>
  )
}
