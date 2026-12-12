import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Image, ImagePreview, Rate, Swiper, Tag } from 'react-vant'
import { toast } from '../utils/toast'
import { useActivity, useActivityStore } from '../store/useActivityStore'
import { getTypeConfig } from '../constants/activityTypes'
import { formatDateTime } from '../utils/date'
import { confirmDelete } from '../utils/dialog'
import { useBack } from '../hooks/useBack'
import NotFoundView from '../components/NotFoundView'
import PageNavBar from '../components/PageNavBar'

/**
 * 记录详情页
 * - NavBar：返回 + 编辑
 * - 照片轮播（左右滑动，点击全屏预览当前图）
 * - 类型标签 + 标题 + 时间 + 地点 + 评分 + 感受
 * - 删除（二次确认）
 */
export default function ActivityDetailPage() {
  const navigate = useNavigate()
  const back = useBack()
  const { id } = useParams()
  const activity = useActivity(id)
  const deleteActivity = useActivityStore((s) => s.deleteActivity)

  // null = 关闭预览，数字 = 从第几张开始预览
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)

  if (!activity) return <NotFoundView title="记录详情" />

  const typeCfg = getTypeConfig(activity.type)
  const { photos } = activity

  const handleDelete = async () => {
    if (!(await confirmDelete())) return
    // 先离开页面再删除，避免删除后瞬间渲染出「记录不存在」
    navigate('/', { replace: true })
    // 写入失败时 store 已提示，记录仍在
    if (await deleteActivity(activity.id)) toast.success('已删除', 1200)
  }

  return (
    <div className="page page-detail">
      <PageNavBar
        title="记录详情"
        onBack={back}
        rightText="✏️ 编辑"
        onClickRight={() => navigate(`/activities/${activity.id}/edit`)}
      />

      {/* 照片轮播 */}
      <div className="detail-carousel">
        {photos.length > 0 ? (
          <Swiper loop={photos.length > 1} autoplay={false}>
            {photos.map((src, i) => (
              <Swiper.Item key={i}>
                <Image
                  src={src}
                  width="100%"
                  height="100%"
                  fit="cover"
                  onClick={() => setPreviewIndex(i)}
                />
              </Swiper.Item>
            ))}
          </Swiper>
        ) : (
          <div className="detail-carousel__placeholder">
            <span>{typeCfg.icon}</span>
            <p>暂无照片</p>
          </div>
        )}
      </div>

      <ImagePreview
        visible={previewIndex !== null}
        images={photos}
        startPosition={previewIndex ?? 0}
        onClose={() => setPreviewIndex(null)}
        swipeDuration={300}
      />

      {/* 信息区 */}
      <div className="detail-info">
        <Tag plain color={typeCfg.color} round>
          {typeCfg.icon} {typeCfg.label}
        </Tag>
        <h1 className="detail-info__title">{activity.title}</h1>
        <div className="detail-info__meta">
          <div>📅 {formatDateTime(activity.startTime)}</div>
          {(activity.locationName || activity.address) && (
            <div>
              📍 {[activity.locationName, activity.address && `(${activity.address})`].filter(Boolean).join(' ')}
            </div>
          )}
        </div>
        {activity.rating > 0 && (
          <div className="detail-info__rating">
            <Rate value={activity.rating} readOnly size="18" color="#ffd21e" voidColor="#c8c9cc" />
            <span className="detail-info__rating-text">{activity.rating.toFixed(1)}</span>
          </div>
        )}
      </div>

      {activity.note && (
        <div className="detail-note">
          <div className="section-title">💬 我的感受</div>
          <p>{activity.note}</p>
        </div>
      )}

      <div className="detail-actions">
        <Button plain type="danger" block round onClick={handleDelete}>
          删除记录
        </Button>
      </div>
    </div>
  )
}
