import { useNavigate } from 'react-router-dom'
import type { Activity } from '../types'
import { getTypeConfig, formatDate } from '../constants/activityTypes'
import { SwipeCell, Button, Rate } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { Dialog, Toast } from 'react-vant'

interface ActivityCardProps {
  activity: Activity
  showDate?: boolean
}

/**
 * 记录卡片组件（首页列表、日历当日列表、分类列表共用）
 * - 展示缩略图、标题、类型标签、评分、日期
 * - 支持左滑显示删除按钮
 * - 点击卡片跳转详情页
 */
export default function ActivityCard({ activity, showDate = true }: ActivityCardProps) {
  const navigate = useNavigate()
  const deleteActivity = useActivityStore((s) => s.deleteActivity)
  const typeCfg = getTypeConfig(activity.type)
  const thumb = activity.photos[0]

  const handleDelete = async () => {
    try {
      const confirmed = await Dialog.confirm({
        title: '确定删除？',
        message: '此操作不可恢复',
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        confirmButtonColor: '#ee0a24',
      })
      if (confirmed) {
        deleteActivity(activity.id)
        Toast.success({ message: '已删除', duration: 1200 })
      }
    } catch {
      // 用户取消，不做处理
    }
  }

  return (
    <SwipeCell
      rightAction={
        <Button type="danger" square style={{ height: '100%' }} onClick={handleDelete}>
          删除
        </Button>
      }
    >
      <div
        className="record-card"
        onClick={() => navigate(`/activities/${activity.id}`)}
      >
        <div
          className="record-card__thumb"
          style={thumb ? { backgroundImage: `url(${thumb})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
        >
          {!thumb && typeCfg.icon}
        </div>
        <div className="record-card__body">
          <div className="record-card__title">{activity.title}</div>
          <div className="record-card__meta">
            <span className="record-card__type" style={{ color: typeCfg.color, background: typeCfg.bg }}>
              {typeCfg.icon} {typeCfg.label}
            </span>
            {activity.rating > 0 && (
              <Rate value={activity.rating} readOnly size="14" voidColor="#eee" />
            )}
            {showDate && (
              <span className="record-card__date">{formatDate(activity.startTime)}</span>
            )}
          </div>
        </div>
      </div>
    </SwipeCell>
  )
}
