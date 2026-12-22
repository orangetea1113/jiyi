import { formatMonthTitle } from '../utils/date'

interface MonthNavigatorProps {
  year: number
  month: number // 0-indexed
  onPrev: () => void
  onNext: () => void
}

/**
 * 月份导航栏：左箭头 + 当前月份标题 + 右箭头
 */
export default function MonthNavigator({ year, month, onPrev, onNext }: MonthNavigatorProps) {
  return (
    <div className="month-bar">
      <button type="button" className="month-arrow" aria-label="上个月" onClick={onPrev}>
        ‹
      </button>
      <span className="month-title" aria-live="polite">{formatMonthTitle(year, month)}</span>
      <button type="button" className="month-arrow" aria-label="下个月" onClick={onNext}>
        ›
      </button>
    </div>
  )
}
