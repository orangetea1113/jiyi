import { useState } from 'react'

interface MonthlyChartProps {
  /** 12 个月的场数（下标 0 = 1 月） */
  values: number[]
  /** 需要强调的月份（场数最多的月，可能并列） */
  highlight: number[]
}

/**
 * 每月场次柱状图（强调式：最多的月份用品牌红，其余为灰色）
 *
 * - 只给最高的柱子标数值，其余月份点一下在上方读数行查看，读数也写在每根柱子的无障碍标签里
 * - 柱宽封顶 24px、顶端 4px 圆角、底部贴基线
 */
export default function MonthlyChart({ values, highlight }: MonthlyChartProps) {
  const [selected, setSelected] = useState<number | null>(null)
  const max = Math.max(1, ...values)
  const readout = selected === null ? null : `${selected + 1}月 · ${values[selected]} 场`

  return (
    <div className="monthly-chart">
      <div className="monthly-chart__readout" aria-live="polite">
        {readout ?? '点击柱子查看每月场次'}
      </div>
      <div className="monthly-chart__plot">
        {values.map((v, i) => {
          const isMax = highlight.includes(i)
          return (
            <button
              type="button"
              key={i}
              className={[
                'monthly-chart__col',
                isMax ? 'is-max' : '',
                selected === i ? 'is-selected' : '',
              ].join(' ')}
              aria-label={`${i + 1}月 ${v} 场`}
              aria-pressed={selected === i}
              onClick={() => setSelected((s) => (s === i ? null : i))}
            >
              {v > 0 && (
                <span className="monthly-chart__bar" style={{ height: `${(v / max) * 100}%` }}>
                  {isMax && <span className="monthly-chart__value">{v}</span>}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="monthly-chart__axis" aria-hidden="true">
        {values.map((_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
    </div>
  )
}
