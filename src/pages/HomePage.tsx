import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PullToRefresh, Tabs } from 'antd-mobile'
import { useActivityStore } from '../store/useActivityStore'
import MonthNavigator from '../components/MonthNavigator'
import TypeFilterBar from '../components/TypeFilterBar'
import ActivityCard from '../components/ActivityCard'
import EmptyState from '../components/EmptyState'
import CalendarGrid from '../components/CalendarGrid'
import { isInMonth, shiftMonth } from '../utils/date'
import type { ActivityType } from '../types'

type ViewMode = 'list' | 'calendar'

/**
 * 首页 — 时间线 / 日历视图
 *
 * - 顶部搜索入口（进入 /search）
 * - 月份导航（前/后切换）
 * - 列表 / 日历视图切换
 * - 横向类型筛选（对列表、日历圆点、当日列表同时生效）
 * - 记录卡片列表（左滑删除、点击跳详情）
 * - 下拉刷新（从本地存储重新读取）
 */
export default function HomePage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)

  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [cursor, setCursor] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [activeType, setActiveType] = useState<ActivityType | 'all'>('all')
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  // 当月 + 类型筛选后的活动（时间倒序）
  const monthActivities = useMemo(
    () =>
      activities
        .filter(
          (a) =>
            isInMonth(a.startTime, cursor.year, cursor.month) &&
            (activeType === 'all' || a.type === activeType),
        )
        .sort((a, b) => b.startTime - a.startTime),
    [activities, cursor, activeType],
  )

  // 日历选中日的活动（时间正序）
  const dayActivities = useMemo(
    () =>
      selectedDay === null
        ? []
        : monthActivities
            .filter((a) => new Date(a.startTime).getDate() === selectedDay)
            .reverse(),
    [monthActivities, selectedDay],
  )

  const changeMonth = (delta: number) => {
    setCursor((c) => shiftMonth(c.year, c.month, delta))
    setSelectedDay(null)
  }

  const handleTypeChange = (type: ActivityType | 'all') => {
    setActiveType(type)
    setSelectedDay(null)
  }

  const reload = useActivityStore((s) => s.reload)

  const goNew = () =>
    navigate(activeType === 'all' ? '/activities/new' : `/activities/new?type=${activeType}`)

  return (
    <div className="page page-home">
      <div className="home-search-bar">
        <button type="button" className="home-search" onClick={() => navigate('/search')}>
          🔍 搜索标题、地点、城市、备注
        </button>
      </div>

      <MonthNavigator
        year={cursor.year}
        month={cursor.month}
        onPrev={() => changeMonth(-1)}
        onNext={() => changeMonth(1)}
      />

      <Tabs
        className="view-tabs"
        activeKey={viewMode}
        onChange={(v) => setViewMode(v as ViewMode)}
        activeLineMode="fixed"
      >
        <Tabs.Tab title="📋 列表" key="list" />
        <Tabs.Tab title="📅 日历" key="calendar" />
      </Tabs>

      <TypeFilterBar active={activeType} onChange={handleTypeChange} />

      {viewMode === 'list' ? (
        <PullToRefresh onRefresh={reload} completeText="已是最新">
          {monthActivities.length > 0 ? (
            <div className="card-list">
              {monthActivities.map((a) => (
                <ActivityCard key={a.id} activity={a} />
              ))}
            </div>
          ) : (
            <EmptyState text="本月还没有记录，去添加第一条吧！" onAction={goNew} />
          )}
        </PullToRefresh>
      ) : (
        <div className="calendar-view">
          <CalendarGrid
            year={cursor.year}
            month={cursor.month}
            activities={monthActivities}
            selectedDate={selectedDay}
            onSelectDate={(day) => setSelectedDay((prev) => (prev === day ? null : day))}
          />

          {selectedDay !== null && (
            <div className="calendar-day-list">
              <div className="calendar-day-list__header">
                📋 {cursor.month + 1}月{selectedDay}日 的记录（{dayActivities.length}条）
              </div>
              {dayActivities.length > 0 ? (
                <div className="card-list">
                  {dayActivities.map((a) => (
                    <ActivityCard key={a.id} activity={a} showDate={false} />
                  ))}
                </div>
              ) : (
                <div className="calendar-day-list__empty">当天无记录</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
