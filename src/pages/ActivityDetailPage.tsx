import { useState, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { NavBar, Tag, Rate, Swiper, Image, ImagePreview, Toast, Dialog, Button } from 'react-vant'
import type { SwiperInstance } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, formatDateTime } from '../constants/activityTypes'

/**
 * 记录详情页（04 文档页面 4）
 *
 * 功能：
 * - NavBar：返回 + 编辑按钮
 * - 照片轮播（Swiper 组件，支持左右滑动、点击全屏预览）
 * - 类型标签 + 标题 + 时间 + 地点 + 评分展示
 * - 我的感受文本块
 * - 底部删除按钮（二次确认弹窗）
 */
export default function ActivityDetailPage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const activity = useActivityStore((s) => (id ? s.activities.find((a) => a.id === id) : undefined))
  const deleteActivity = useActivityStore((s) => s.deleteActivity)

  const [previewVisible, setPreviewVisible] = useState(false)
  const swiperRef = useRef<SwiperInstance>(null)

  if (!activity) {
    return (
      <div className="page">
        <NavBar title="记录详情" leftText="返回" leftArrow onClickLeft={() => navigate(-1)} />
        <div className="empty-state">
          <p>记录不存在或已被删除</p>
          <Button type="primary" size="small" onClick={() => navigate('/', { replace: true })}>
            返回首页
          </Button>
        </div>
      </div>
    )
  }

  const typeCfg = getTypeConfig(activity.type)
  const photos = activity.photos

  // 删除确认
  const handleDelete = async () => {
    try {
      const confirmed = await Dialog.confirm({
        title: '⚠️ 确定删除？',
        message: '此操作不可恢复',
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        confirmButtonColor: '#ee0a24',
      })
      if (confirmed) {
        deleteActivity(activity.id)
        Toast.success({ message: '已删除', duration: 1200 })
        setTimeout(() => navigate('/', { replace: true }), 300)
      }
    } catch {
      // 取消
    }
  }

  return (
    <div className="page page-detail">
      <NavBar
        title="记录详情"
        leftText="返回"
        leftArrow
        onClickLeft={() => navigate(-1)}
        rightText="✏️ 编辑"
        onClickRight={() => navigate(`/activities/${activity.id}/edit`)}
      />

      {/* 照片轮播（约 1/3 屏，底部圆点指示器） */}
      <div className="detail-carousel">
        {photos.length > 0 ? (
          <Swiper
            ref={swiperRef}
            initialSwipe={0}
            loop={photos.length > 1}
            autoplay={false}
          >
            {photos.map((src, i) => (
              <Swiper.Item key={i}>
                <Image
                  src={src}
                  width="100%"
                  height="100%"
                  fit="cover"
                  onClick={() => setPreviewVisible(true)}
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

        {/* 全屏图片预览 */}
        <ImagePreview
          visible={previewVisible}
          images={photos}
          onClose={() => setPreviewVisible(false)}
          swipeDuration={300}
        />
      </div>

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

      {/* 感受 */}
      {activity.note && (
        <div className="detail-note">
          <div className="section-title">💬 我的感受</div>
          <p>{activity.note}</p>
        </div>
      )}

      {/* 删除按钮 */}
      <div className="detail-actions">
        <Button plain type="danger" block round onClick={handleDelete}>
          删除记录
        </Button>
      </div>
    </div>
  )
}
