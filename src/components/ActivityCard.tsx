import { memo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Rate, SwipeCell } from 'react-vant'
import { toast } from '../utils/toast'
import type { Activity } from '../types'
import { getTypeConfig } from '../constants/activityTypes'
import { formatDate } from '../utils/date'
import { confirmDelete } from '../utils/dialog'
import { useActivityStore } from '../store/useActivityStore'

interface ActivityCardProps {
  activity: Activity
  showDate?: boolean
}

/**
 * 记录卡片（首页列表、日历当日列表、分类列表共用）
 * - 展示缩略图、标题、类型标签、评分、日期
 * - 左滑显示删除按钮
 * - 点击卡片跳转详情页
 */
function ActivityCard({ activity, showDate = true }: ActivityCardProps) {
  const navigate = useNavigate()
  const deleteActivity = useActivityStore((s) => s.deleteActivity)
  const typeCfg = getTypeConfig(activity.type)
  const thumb = activity.photos[0]

  const handleDelete = async () => {
    if (!(await confirmDelete())) return
    if (!(await deleteActivity(activity.id))) return // 写入失败时 store 已提示
    toast.success('已删除', 1200)
  }

  return (
    <SwipeCell
      rightAction={
        <Button type="danger" square style={{ height: '100%' }} onClick={handleDelete}>
          删除
        </Button>
      }
    >
      <div className="record-card" onClick={() => navigate(`/activities/${activity.id}`)}>
        <div
          className="record-card__thumb"
          style={
            thumb
              ? { backgroundImage: `url("${thumb}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
              : undefined
          }
        >
          {!thumb && typeCfg.icon}
        </div>
        <div className="record-card__body">
          <div className="record-card__title">{activity.title}</div>
          <div className="record-card__meta">
            <span className="record-card__type" style={{ color: typeCfg.color, background: typeCfg.bg }}>
              {typeCfg.icon} {typeCfg.label}
            </span>
            {activity.rating > 0 && <Rate value={activity.rating} readOnly size="14" voidColor="#eee" />}
            {showDate && <span className="record-card__date">{formatDate(activity.startTime)}</span>}
          </div>
        </div>
      </div>
    </SwipeCell>
  )
}

export default memo(ActivityCard)
