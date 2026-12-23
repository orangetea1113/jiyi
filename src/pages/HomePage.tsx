import { Fragment, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PullToRefresh, Tabs } from 'antd-mobile'
import { useActivityStore } from '../store/useActivityStore'
import { resolveType } from '../constants/activityTypes'
import MonthNavigator from '../components/MonthNavigator'
import TypeFilterBar from '../components/TypeFilterBar'
import ActivityCard from '../components/ActivityCard'
import EmptyState from '../components/EmptyState'
import CalendarGrid from '../components/CalendarGrid'
import OnThisDayCard from '../components/OnThisDayCard'
import {
  formatMonthParam,
  formatMonthTitle,
  groupByMonth,
  isInMonth,
  parseMonthParam,
  shiftMonth,
} from '../utils/date'
import type { ActivityType } from '../types'

type ViewMode = 'list' | 'calendar' | 'all'
const VIEW_MODES: readonly ViewMode[] = ['list', 'calendar', 'all']
const isViewMode = (v: string | null): v is ViewMode => VIEW_MODES.includes(v as ViewMode)

/**
 * 首页 — 时间线 / 日历视图
 *
 * - 顶部搜索入口（进入 /search）
 * - 那年今日：往年今天的记录（没有时不显示，不受类型筛选影响）
 * - 月份导航（前/后切换；「全部」视图不显示）
 * - 列表 / 日历 / 全部 视图切换：「全部」按月分组列出所有记录，点月份标题跳到该月列表
 * - 视图与月份记在 URL（?view= / ?month=2026-08），从详情页返回时保持不变
 * - 横向类型筛选（对所有视图同时生效）
 * - 记录卡片列表（左滑删除、点击跳详情）
 * - 下拉刷新（从本地存储重新读取）
 */
export default function HomePage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)

  const [searchParams, setSearchParams] = useSearchParams()
  const rawView = searchParams.get('view')
  const viewMode: ViewMode = isViewMode(rawView) ? rawView : 'list'
  const monthParam = searchParams.get('month')
  const cursor = useMemo(() => {
    const parsed = parseMonthParam(monthParam)
    if (parsed) return parsed
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  }, [monthParam])

  /** 更新视图 / 月份（替换历史记录，不让「返回」逐个回退切换操作）；默认值不写进 URL */
  const setView = (view: ViewMode, month = cursor) => {
    const now = new Date()
    const isCurrentMonth = month.year === now.getFullYear() && month.month === now.getMonth()
    const next = new URLSearchParams()
    if (view !== 'list') next.set('view', view)
    if (!isCurrentMonth) next.set('month', formatMonthParam(month.year, month.month))
    setSearchParams(next, { replace: true })
  }
  const [activeType, setActiveType] = useState<ActivityType | 'all'>('all')
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  // 类型筛选后的全部活动（时间倒序）
  const filteredActivities = useMemo(
    () =>
      activities
        .filter((a) => activeType === 'all' || resolveType(a.type) === activeType)
        .sort((a, b) => b.startTime - a.startTime),
    [activities, activeType],
  )

  // 当月活动
  const monthActivities = useMemo(
    () => filteredActivities.filter((a) => isInMonth(a.startTime, cursor.year, cursor.month)),
    [filteredActivities, cursor],
  )

  // 「全部」视图的月份分组（只在该视图下计算）
  const monthGroups = useMemo(
    () => (viewMode === 'all' ? groupByMonth(filteredActivities) : []),
    [viewMode, filteredActivities],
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
    setView(viewMode, shiftMonth(cursor.year, cursor.month, delta))
    setSelectedDay(null)
  }

  const openMonth = (year: number, month: number) => {
    setView('list', { year, month })
    setSelectedDay(null)
    document.querySelector('.app-main')?.scrollTo({ top: 0 })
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
      <h1 className="sr-only">时间线</h1>
      <div className="home-search-bar">
        <button type="button" className="home-search" onClick={() => navigate('/search')}>
          🔍 搜索标题、地点、城市、备注
        </button>
      </div>

      <OnThisDayCard activities={activities} />

      {viewMode !== 'all' && (
        <MonthNavigator
          year={cursor.year}
          month={cursor.month}
          onPrev={() => changeMonth(-1)}
          onNext={() => changeMonth(1)}
        />
      )}

      <Tabs
        className="view-tabs"
        activeKey={viewMode}
        onChange={(v) => setView(v as ViewMode)}
        activeLineMode="fixed"
      >
        <Tabs.Tab title="📋 列表" key="list" />
        <Tabs.Tab title="📅 日历" key="calendar" />
        <Tabs.Tab title="🗂️ 全部" key="all" />
      </Tabs>

      <TypeFilterBar active={activeType} onChange={handleTypeChange} />

      {viewMode === 'all' ? (
        <PullToRefresh onRefresh={reload} completeText="已是最新">
          {monthGroups.length > 0 ? (
            <div className="timeline-all">
              {monthGroups.map((g) => (
                <Fragment key={`${g.year}-${g.month}`}>
                  <button
                    type="button"
                    className="timeline-all__month"
                    onClick={() => openMonth(g.year, g.month)}
                  >
                    <span>{formatMonthTitle(g.year, g.month)}</span>
                    <span className="timeline-all__count">{g.items.length} 条 ›</span>
                  </button>
                  <div className="card-list timeline-all__group">
                    {g.items.map((a) => (
                      <ActivityCard key={a.id} activity={a} />
                    ))}
                  </div>
                </Fragment>
              ))}
            </div>
          ) : (
            <EmptyState
              text={activeType === 'all' ? '还没有记录，去添加第一条吧！' : '这个类型还没有记录'}
              onAction={goNew}
            />
          )}
        </PullToRefresh>
      ) : viewMode === 'list' ? (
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
