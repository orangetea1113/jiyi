import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Tag } from 'antd-mobile'
import { useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, isActivityType, resolveType, typeInkStyle } from '../constants/activityTypes'
import { useBack } from '../hooks/useBack'
import { coordKey } from '../utils/location'
import { hasLabel, labelText } from '../utils/labels'
import ActivityCard from '../components/ActivityCard'
import EmptyState from '../components/EmptyState'
import PageNavBar from '../components/PageNavBar'

/**
 * 分类记录列表页（从「我的」或足迹地图进入）
 * URL 参数：type=活动类型（缺省/非法值视为全部）、location=地点名称、
 * coord=归一化坐标（可选，从足迹地图进入时携带，与地图聚合规则一致，区分同名不同城的地点）、
 * year=年份（可选，从年度回顾进入时携带，列表条数与回顾中的统计一致）、
 * companion=同行人、tag=标签、cast=卡司、artist=艺术家 / 主题（从详情页点击进入，不区分大小写）
 */
export default function ActivityListPage() {
  const navigate = useNavigate()
  const back = useBack('/profile')
  const [searchParams] = useSearchParams()
  const rawType = searchParams.get('type')
  const type = isActivityType(rawType) ? rawType : null
  const location = searchParams.get('location')
  const companion = searchParams.get('companion')
  const tag = searchParams.get('tag')
  const cast = searchParams.get('cast')
  const artist = searchParams.get('artist')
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
            (!type || resolveType(a.type) === type) &&
            (!location || a.locationName === location) &&
            (!coord || coordKey(a) === coord) &&
            (!companion || hasLabel(a, 'companions', companion)) &&
            (!tag || hasLabel(a, 'tags', tag)) &&
            (!cast || hasLabel(a, 'cast', cast)) &&
            (!artist || hasLabel(a, 'artists', artist)) &&
            (!year || new Date(a.startTime).getFullYear() === year),
        )
        .sort((a, b) => b.startTime - a.startTime),
    [activities, type, location, coord, companion, tag, cast, artist, year],
  )

  const title = (() => {
    if (location) return `📍 ${location}`
    if (companion) return `👥 和 ${companion}`
    if (tag) return `🏷️ ${labelText(tag, 'tags')}`
    if (cast) return `🌟 ${cast}`
    if (artist) return `🎨 ${artist}`
    if (typeCfg) return `${typeCfg.icon} ${typeCfg.label}记录`
    return '📋 全部记录'
  })()

  return (
    <div className="page page-list">
      <PageNavBar title={title} onBack={back} />

      <div className="list-summary">
        共 {filtered.length} 条记录
        {typeCfg && (
          <Tag
            fill="outline"
            color="var(--type-ink)"
            className="type-ink"
            round
            style={{ ...typeInkStyle(typeCfg.color, typeCfg.bg), marginLeft: 8 }}
          >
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
