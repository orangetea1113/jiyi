import { memo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Rate, SwipeAction } from 'antd-mobile'
import { toast } from '../utils/toast'
import type { Activity } from '../types'
import { getTypeConfig } from '../constants/activityTypes'
import { formatDate } from '../utils/date'
import { confirmDelete } from '../utils/dialog'
import { useActivityStore } from '../store/useActivityStore'
import type { PinyinMatcher, SearchSnippet } from '../utils/search'
import Highlight from './Highlight'
import { usePhotoUrl } from '../hooks/usePhotoUrls'

interface ActivityCardProps {
  activity: Activity
  showDate?: boolean
  /** 搜索结果：高亮标题与片段中的关键词（已归一化） */
  keywords?: readonly string[]
  /** 搜索结果：标题之外的命中位置（地点 / 备注片段） */
  snippet?: SearchSnippet | null
  /** 搜索结果：拼音匹配函数，用于高亮拼音命中的汉字 */
  pinyin?: PinyinMatcher | null
}

const SNIPPET_ICON: Record<SearchSnippet['field'], string> = { location: '📍', note: '📝' }

/**
 * 记录卡片（首页列表、日历当日列表、分类列表、搜索结果共用）
 * - 展示缩略图、标题、类型标签、评分、日期
 * - 搜索结果额外高亮关键词，并展示命中的地点 / 备注片段
 * - 左滑显示删除按钮
 * - 点击卡片跳转详情页
 */
function ActivityCard({ activity, showDate = true, keywords, snippet, pinyin }: ActivityCardProps) {
  const navigate = useNavigate()
  const deleteActivity = useActivityStore((s) => s.deleteActivity)
  const typeCfg = getTypeConfig(activity.type)
  const hasPhoto = activity.photos.length > 0
  const thumb = usePhotoUrl(activity.photos[0], 'thumb')

  const handleDelete = async () => {
    if (!(await confirmDelete())) return
    if (!(await deleteActivity(activity.id))) return // 写入失败时 store 已提示
    toast.success('已删除', 1200)
  }

  return (
    <SwipeAction rightActions={[{ key: 'delete', text: '删除', color: 'danger', onClick: handleDelete }]}>
      <div className="record-card" onClick={() => navigate(`/activities/${activity.id}`)}>
        <div
          className="record-card__thumb"
          style={
            thumb
              ? { backgroundImage: `url("${thumb}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
              : undefined
          }
        >
          {!hasPhoto && typeCfg.icon}
        </div>
        <div className="record-card__body">
          <div className="record-card__title">
            {keywords ? <Highlight text={activity.title} keywords={keywords} pinyin={pinyin} /> : activity.title}
          </div>
          {snippet && (
            <div className="record-card__snippet">
              {SNIPPET_ICON[snippet.field]}{' '}
              {/* 备注不参与拼音匹配，也就不做拼音高亮 */}
              <Highlight text={snippet.text} keywords={keywords ?? []} pinyin={snippet.field === 'note' ? null : pinyin} />
            </div>
          )}
          <div className="record-card__meta">
            <span className="record-card__type" style={{ color: typeCfg.color, background: typeCfg.bg }}>
              {typeCfg.icon} {typeCfg.label}
            </span>
            {activity.rating > 0 && (
              <Rate className="record-card__rate" value={activity.rating} readOnly />
            )}
            {showDate && <span className="record-card__date">{formatDate(activity.startTime)}</span>}
          </div>
        </div>
      </div>
    </SwipeAction>
  )
}

export default memo(ActivityCard)
