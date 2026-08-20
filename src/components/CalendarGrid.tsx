import { useMemo } from 'react'
import type { Activity } from '../types'
import { getDaysInMonth, getDayOfWeek, getTypeConfig } from '../constants/activityTypes'

interface CalendarGridProps {
  year: number
  month: number // 0-indexed
  activities: Activity[]
  selectedDate: number | null // 选中的日期（day 数字）
  onSelectDate: (day: number) => void
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

/**
 * 自定义月历网格（04 文档页面 3）
 * - 标准月历布局，周一~周日
 * - 有记录的日期显示彩色圆点（不同类型不同颜色）
 * - 点击有圆点的日期展开当日记录列表
 * - 点击无圆点的日期轻提示
 */
export default function CalendarGrid({
  year,
  month,
  activities,
  selectedDate,
  onSelectDate,
}: CalendarGridProps) {
  const daysInMonth = getDaysInMonth(year, month)
  const firstDayOfWeek = getDayOfWeek(year, month, 1)

  // 按"日"分组的当月活动
  const dayActivityMap = useMemo(() => {
    const map = new Map<number, Activity[]>()
    for (const a of activities) {
      const d = new Date(a.startTime)
      if (d.getFullYear() === year && d.getMonth() === month) {
        const day = d.getDate()
        const arr = map.get(day) ?? []
        arr.push(a)
        map.set(day, arr)
      }
    }
    return map
  }, [activities, year, month])

  // 生成日历格子数组（含前置空位）
  const cells: (number | null)[] = []
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push(null)
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(d)
  }

  // 补齐到 6 行（42 格）
  while (cells.length < 42) {
    cells.push(null)
  }

  return (
    <div className="calendar-grid">
      <div className="calendar-grid__weekdays">
        {WEEKDAYS.map((w) => (
          <span key={w} className="calendar-grid__weekday">
            {w}
          </span>
        ))}
      </div>
      <div className="calendar-grid__body">
        {cells.map((day, idx) => {
          if (day === null) {
            return <div key={idx} className="calendar-grid__cell calendar-grid__cell--empty" />
          }
          const dayActivities = dayActivityMap.get(day)
          const hasActivities = dayActivities && dayActivities.length > 0
          const isSelected = selectedDate === day

          return (
            <div
              key={idx}
              className={`calendar-grid__cell ${hasActivities ? 'has-record' : ''} ${isSelected ? 'selected' : ''}`}
              onClick={() => hasActivities && onSelectDate(day)}
            >
              <span className="calendar-grid__day">{day}</span>
              {hasActivities && (
                <div className="calendar-grid__dots">
                  {dayActivities!.slice(0, 4).map((a, i) => (
                    <span
                      key={i}
                      className="calendar-grid__dot"
                      style={{ background: getTypeConfig(a.type).color }}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
