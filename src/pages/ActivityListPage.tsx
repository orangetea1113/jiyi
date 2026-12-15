import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Tag } from 'antd-mobile'
import { useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, isActivityType } from '../constants/activityTypes'
import { useBack } from '../hooks/useBack'
import { coordKey } from '../utils/location'
import ActivityCard from '../components/ActivityCard'
import EmptyState from '../components/EmptyState'
import PageNavBar from '../components/PageNavBar'

/**
 * 分类记录列表页（从「我的」或足迹地图进入）
 * URL 参数：type=活动类型（缺省/非法值视为全部）、location=地点名称、
 * coord=归一化坐标（可选，从足迹地图进入时携带，与地图聚合规则一致，区分同名不同城的地点）、
 * year=年份（可选，从年度回顾进入时携带，列表条数与回顾中的统计一致）
 */
export default function ActivityListPage() {
  const navigate = useNavigate()
  const back = useBack('/profile')
  const [searchParams] = useSearchParams()
  const rawType = searchParams.get('type')
  const type = isActivityType(rawType) ? rawType : null
  const location = searchParams.get('location')
  const coord = searchParams.get('coord')
  const rawYear = searchParams.get('year')
  const year = rawYear && /^\d{4}$/.test(rawYear) ? Number(rawYear) : null
  const typeCfg = type ? getTypeConfig(type) : null

  const activities = useActivityStore((s) => s.activities)

  const filtered = useMemo(
    () =>
      activities
        .filter(
          (a) =>
            (!type || a.type === type) &&
            (!location || a.locationName === location) &&
            (!coord || coordKey(a) === coord) &&
            (!year || new Date(a.startTime).getFullYear() === year),
        )
        .sort((a, b) => b.startTime - a.startTime),
    [activities, type, location, coord, year],
  )

  const title = location
    ? `📍 ${location}`
    : typeCfg
      ? `${typeCfg.icon} ${typeCfg.label}记录`
      : '📋 全部记录'

  return (
    <div className="page page-list">
      <PageNavBar title={title} onBack={back} />

      <div className="list-summary">
        共 {filtered.length} 条记录
        {typeCfg && (
          <Tag fill="outline" color={typeCfg.color} round style={{ marginLeft: 8 }}>
            {typeCfg.icon} {typeCfg.label}
          </Tag>
        )}
        {year && (
          <Tag fill="outline" color="default" round style={{ marginLeft: 8 }}>
            {year} 年
          </Tag>
        )}
        {location && (
          <Tag fill="outline" color="primary" round style={{ marginLeft: 8 }}>
            📍 {location}
          </Tag>
        )}
      </div>

      {filtered.length > 0 ? (
        <div className="card-list">
          {filtered.map((a) => (
            <ActivityCard key={a.id} activity={a} />
          ))}
        </div>
      ) : (
        <EmptyState
          text={location ? '这个地点还没有记录' : '该分类下还没有记录'}
          onAction={() => navigate(type ? `/activities/new?type=${type}` : '/activities/new')}
        />
      )}
    </div>
  )
}
