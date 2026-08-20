import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { NavBar, Tag } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { getTypeConfig } from '../constants/activityTypes'
import ActivityCard from '../components/ActivityCard'
import EmptyState from '../components/EmptyState'
import type { ActivityType } from '../types'

/**
 * 分类记录列表页（从「我的」页面点击分类进入）
 *
 * 功能：
 * - 读取 URL 参数 type / location 进行筛选
 * - 展示筛选后的记录卡片列表
 * - 支持左滑删除、点击跳转详情
 */
export default function ActivityListPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const typeParam = searchParams.get('type') as (ActivityType | 'all' | null)
  const locationParam = searchParams.get('location')

  const activities = useActivityStore((s) => s.activities)

  const filtered = useMemo(() => {
    return activities
      .filter((a) => {
        if (typeParam && typeParam !== 'all' && a.type !== typeParam) return false
        if (locationParam && a.locationName !== locationParam) return false
        return true
      })
      .sort((a, b) => b.startTime - a.startTime)
  }, [activities, typeParam, locationParam])

  const title = locationParam
    ? `📍 ${locationParam}的记录`
    : typeParam && typeParam !== 'all'
      ? `${getTypeConfig(typeParam).icon} ${getTypeConfig(typeParam).label}记录`
      : '📋 全部记录'

  return (
    <div className="page page-list">
      <NavBar
        title={title}
        leftText="返回"
        leftArrow
        onClickLeft={() => navigate(-1)}
      />

      {/* 统计 */}
      <div className="list-summary">
        共 {filtered.length} 条记录
        {typeParam && typeParam !== 'all' && (
          <Tag plain color={getTypeConfig(typeParam).color} round style={{ marginLeft: 8 }}>
            {getTypeConfig(typeParam).icon} {getTypeConfig(typeParam).label}
          </Tag>
        )}
        {locationParam && (
          <Tag plain type="primary" round style={{ marginLeft: 8 }}>
            📍 {locationParam}
          </Tag>
        )}
      </div>

      {/* 列表 */}
      {filtered.length > 0 ? (
        <div className="card-list">
          {filtered.map((a) => (
            <ActivityCard key={a.id} activity={a} />
          ))}
        </div>
      ) : (
        <EmptyState
          text="该分类下还没有记录"
          actionText="去记录"
          onAction={() => navigate('/activities/new')}
        />
      )}
    </div>
  )
}
