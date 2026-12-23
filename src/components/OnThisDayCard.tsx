import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Activity } from '../types'
import { getTypeConfig } from '../constants/activityTypes'
import { formatDateForFile } from '../utils/date'
import { findOnThisDay, hideOnThisDayToday, isOnThisDayHidden } from '../utils/onThisDay'

/** 默认显示的条数，多出的点「展开」 */
const COLLAPSED_COUNT = 3

/**
 * 首页「那年今日」卡片：往年今天的记录，点击进入详情。
 * 没有记录时不显示；可「今天不再显示」，第二天恢复。
 */
export default function OnThisDayCard({ activities }: { activities: readonly Activity[] }) {
  const navigate = useNavigate()
  const headingId = useId()
  // 每次渲染按当前日期计算（只遍历一遍记录），跨过午夜后自然换成新的一天
  const today = formatDateForFile()
  // 记下隐藏的是哪一天：页面开着跨过午夜，第二天重新显示
  const [hiddenDay, setHiddenDay] = useState(() => (isOnThisDayHidden() ? today : null))
  const [expanded, setExpanded] = useState(false)

  if (hiddenDay === today) return null
  const groups = findOnThisDay(activities)
  if (groups.length === 0) return null

  const rows = groups.flatMap((g) => g.items.map((a) => ({ a, yearsAgo: g.yearsAgo })))
  const visible = expanded ? rows : rows.slice(0, COLLAPSED_COUNT)

  const hide = () => {
    hideOnThisDayToday()
    setHiddenDay(today)
  }

  return (
    <section className="on-this-day" aria-labelledby={headingId}>
      <div className="on-this-day__header">
        <h2 id={headingId} className="on-this-day__title">
          📅 那年今日
        </h2>
        <button type="button" className="on-this-day__hide" onClick={hide}>
          今天不再显示
        </button>
      </div>
      <ul className="on-this-day__list">
        {visible.map(({ a, yearsAgo }) => {
          const type = getTypeConfig(a.type)
          return (
            <li key={a.id}>
              <button type="button" className="on-this-day__item" onClick={() => navigate(`/activities/${a.id}`)}>
                <span className="on-this-day__ago">{yearsAgo} 年前</span>
                <span className="on-this-day__icon" aria-hidden="true">
                  {type.icon}
                </span>
                <span className="on-this-day__name">{a.title}</span>
                {a.locationName && <span className="on-this-day__place">{a.locationName}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {rows.length > COLLAPSED_COUNT && (
        <button type="button" className="on-this-day__more" onClick={() => setExpanded((v) => !v)}>
          {expanded ? '收起' : `展开全部 ${rows.length} 条`}
        </button>
      )}
    </section>
  )
}
