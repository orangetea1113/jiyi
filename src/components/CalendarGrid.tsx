import { useMemo } from 'react'
import type { Activity } from '../types'
import { getTypeConfig } from '../constants/activityTypes'
import { getDaysInMonth, getFirstWeekday } from '../utils/date'
import { pressable } from '../utils/a11y'

interface CalendarGridProps {
  year: number
  month: number // 0-indexed
  /** 已按当月 + 类型筛选好的活动 */
  activities: Activity[]
  /** 选中的日期（day 数字） */
  selectedDate: number | null
  onSelectDate: (day: number) => void
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const MAX_DOTS = 4

/**
 * 自定义月历网格（周日开头，固定 6 行避免切月时高度跳动）
 * - 有记录的日期显示彩色圆点（不同类型不同颜色）
 * - 点击有记录的日期展开当日记录列表
 */
export default function CalendarGrid({
  year,
  month,
  activities,
  selectedDate,
  onSelectDate,
}: CalendarGridProps) {
  // 按「日」分组
  const dayActivityMap = useMemo(() => {
    const map = new Map<number, Activity[]>()
    for (const a of activities) {
      const day = new Date(a.startTime).getDate()
      const arr = map.get(day)
      if (arr) arr.push(a)
      else map.set(day, [a])
    }
    return map
  }, [activities])

  const leading = getFirstWeekday(year, month)
  const daysInMonth = getDaysInMonth(year, month)
  const cells = Array.from({ length: 42 }, (_, i) => {
    const day = i - leading + 1
    return day >= 1 && day <= daysInMonth ? day : null
  })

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
          const classes = ['calendar-grid__cell']
          if (dayActivities) classes.push('has-record')
          if (selectedDate === day) classes.push('selected')

          return (
            <div
              key={idx}
              className={classes.join(' ')}
              {...(dayActivities && {
                ...pressable(() => onSelectDate(day)),
                'aria-label': `${day} 日，${dayActivities.length} 条记录`,
                'aria-pressed': selectedDate === day,
              })}
            >
              <span className="calendar-grid__day">{day}</span>
              {dayActivities && (
                <div className="calendar-grid__dots">
                  {dayActivities.slice(0, MAX_DOTS).map((a) => (
                    <span
                      key={a.id}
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
