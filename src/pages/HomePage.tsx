import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tabs, PullRefresh, Toast } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import MonthNavigator from '../components/MonthNavigator'
import TypeFilterBar from '../components/TypeFilterBar'
import ActivityCard from '../components/ActivityCard'
import EmptyState from '../components/EmptyState'
import CalendarGrid from '../components/CalendarGrid'
import type { ActivityType } from '../types'

/**
 * 首页 — 时间线 / 日历视图（04 文档页面 1 + 页面 3）
 *
 * 功能：
 * - 月份导航（前/后切换）
 * - 列表 / 日历视图切换（Tabs）
 * - 横向类型筛选标签
 * - 记录卡片列表（左滑删除、点击跳详情）
 * - 空状态展示
 * - 下拉刷新
 */
export default function HomePage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)

  // 视图模式：list | calendar
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list')

  // 当前年月
  const [cursor, setCursor] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })

  // 类型筛选
  const [activeType, setActiveType] = useState<ActivityType | 'all'>('all')

  // 日历选中日期
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  // 当月活动（按类型筛选）
  const monthActivities = useMemo(() => {
    return activities
      .filter((a) => {
        const d = new Date(a.startTime)
        return d.getFullYear() === cursor.year && d.getMonth() === cursor.month
      })
      .filter((a) => activeType === 'all' || a.type === activeType)
      .sort((a, b) => b.startTime - a.startTime)
  }, [activities, cursor, activeType])

  // 日历当日活动列表
  const dayActivities = useMemo(() => {
    if (selectedDay === null) return []
    return activities
      .filter((a) => {
        const d = new Date(a.startTime)
        return (
          d.getFullYear() === cursor.year &&
          d.getMonth() === cursor.month &&
          d.getDate() === selectedDay
        )
      })
      .sort((a, b) => a.startTime - b.startTime)
  }, [activities, cursor, selectedDay])

  // 月份切换
  const prevMonth = () => {
    setCursor((c) => {
      const m = c.month - 1
      if (m < 0) return { year: c.year - 1, month: 11 }
      return { ...c, month: m }
    })
    setSelectedDay(null)
  }
  const nextMonth = () => {
    setCursor((c) => {
      const m = c.month + 1
      if (m > 11) return { year: c.year + 1, month: 0 }
      return { ...c, month: m }
    })
    setSelectedDay(null)
  }

  // 下拉刷新
  const onRefresh = async () => {
    await new Promise((r) => setTimeout(r, 500))
    Toast.success({ message: '刷新成功', duration: 800 })
  }

  // 日历点击日期
  const handleSelectDate = (day: number) => {
    setSelectedDay((prev) => (prev === day ? null : day))
  }

  // 空状态操作
  const goNew = () => navigate('/activities/new')

  return (
    <div className="page page-home">
      {/* 月份导航 */}
      <MonthNavigator
        year={cursor.year}
        month={cursor.month}
        onPrev={prevMonth}
        onNext={nextMonth}
      />

      {/* 视图切换 */}
      <Tabs
        active={viewMode}
        onChange={(v) => setViewMode(v as 'list' | 'calendar')}
        color="#ee0a24"
        titleInactiveColor="#969799"
        titleActiveColor="#ee0a24"
      >
        <Tabs.TabPane title="📋 列表" name="list" />
        <Tabs.TabPane title="📅 日历" name="calendar" />
      </Tabs>

      {/* 类型筛选 */}
      <TypeFilterBar active={activeType} onChange={setActiveType} />

      {/* 内容区 */}
      {viewMode === 'list' ? (
        <PullRefresh onRefresh={onRefresh} successText="刷新成功">
          {monthActivities.length > 0 ? (
            <div className="card-list">
              {monthActivities.map((a) => (
                <ActivityCard key={a.id} activity={a} />
              ))}
            </div>
          ) : (
            <EmptyState text="本月还没有记录，去添加第一条吧！" onAction={goNew} />
          )}
        </PullRefresh>
      ) : (
        <div className="calendar-view">
          <CalendarGrid
            year={cursor.year}
            month={cursor.month}
            activities={activities.filter((a) =>
              activeType === 'all' ? true : a.type === activeType,
            )}
            selectedDate={selectedDay}
            onSelectDate={handleSelectDate}
          />

          {/* 当日记录列表 */}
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
