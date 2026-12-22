import { useActivityTypes } from '../hooks/useActivityTypes'
import type { ActivityType } from '../types'

interface TypeFilterBarProps {
  active: ActivityType | 'all'
  onChange: (type: ActivityType | 'all') => void
}

/**
 * 横向滚动的类型筛选标签栏
 * - 全部 + 所有活动类型（含自定义）
 * - 点击切换选中态
 */
export default function TypeFilterBar({ active, onChange }: TypeFilterBarProps) {
  const types = useActivityTypes()
  const items: { value: ActivityType | 'all'; label: string; icon: string }[] = [
    { value: 'all', label: '全部', icon: '📋' },
    ...types.map((t) => ({ value: t.value, label: t.label, icon: t.icon })),
  ]

  return (
    <div className="type-filter" role="group" aria-label="按类型筛选">
      {items.map((item) => (
        <button
          type="button"
          key={item.value}
          className={`type-pill ${active === item.value ? 'active' : ''}`}
          aria-pressed={active === item.value}
          onClick={() => onChange(item.value)}
        >
          {item.icon} {item.label}
        </button>
      ))}
    </div>
  )
}
