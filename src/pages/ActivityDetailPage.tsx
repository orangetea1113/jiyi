import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ActionSheet, Button, Image, ImageViewer, Rate, Swiper, Tag, type ActionSheetProps } from 'antd-mobile'
import { useActivity, useActivityStore } from '../store/useActivityStore'
import { deleteWithUndo } from '../store/deleteWithUndo'
import { getTypeConfig, typeInkStyle } from '../constants/activityTypes'
import { formatDateTime } from '../utils/date'
import { useBack } from '../hooks/useBack'
import NotFoundView from '../components/NotFoundView'
import PageNavBar from '../components/PageNavBar'
import { usePhotoUrls } from '../hooks/usePhotoUrls'
import { addressText, amapNavigationUrl, amapViewUrl } from '../utils/mapLinks'
import { copyText } from '../utils/clipboard'
import { formatCost } from '../utils/cost'
import { labelText } from '../utils/labels'
import { toast } from '../utils/toast'
import SharePosterPopup, { type Poster } from '../components/SharePosterPopup'
import { getPhotoUrl } from '../store/photos'
import { blobToDataURL, renderWithPhotoFallback } from '../utils/canvas'
import { recordPosterContent, renderRecordPoster, type RecordPosterOptions } from '../utils/recordPoster'
import { formatDateForFile } from '../utils/date'
import { detailRows } from '../utils/details'

type Action = ActionSheetProps['actions'][number]

/**
 * 记录详情页
 * - NavBar：返回 + 编辑
 * - 照片轮播（左右滑动，点击全屏预览当前图）
 * - 类型标签 + 标题 + 时间 + 地点 + 花费 + 同行人 + 标签 + 评分 + 感受（同行人、标签可点击查看相关记录）
 * - 类型专属字段（utils/details）：演出种类、卡司、座位、密室结果、剧本杀角色等；卡司、艺术家可点击查看相关记录
 * - 点击地点：在高德地图中查看 / 导航 / 复制地址
 * - 再记一次：以本条为模板新建（沿用类型、名称、地点）
 * - 生成分享图：票根样式（utils/recordPoster），预览里可选择是否显示感受、同行人
 * - 删除（底部提示条可撤销）
 */
export default function ActivityDetailPage() {
  const navigate = useNavigate()
  const back = useBack()
  const { id } = useParams()
  const activity = useActivity(id)
  const photos = usePhotoUrls(activity?.photos ?? [], 'full').map((url) => url ?? '')
  const [locationSheetVisible, setLocationSheetVisible] = useState(false)
  const allActivities = useActivityStore((s) => s.activities)
  const [poster, setPoster] = useState<Poster | null>(null)
  const [posterOptions, setPosterOptions] = useState<RecordPosterOptions>({ note: true, companions: true })
  const [generating, setGenerating] = useState(false)

  if (!activity) return <NotFoundView title="记录详情" />

  const generatePoster = async (options: RecordPosterOptions) => {
    if (generating) return
    setGenerating(true)
    setPosterOptions(options)
    try {
      const content = recordPosterContent(activity, allActivities, options)
      // 照片引用 → 可绘制的 URL（照片库中已不存在时不画照片）
      content.photo = content.photo ? ((await getPhotoUrl(content.photo, 'full')) ?? null) : null
      const blob = await renderWithPhotoFallback((withPhoto) =>
        renderRecordPoster(withPhoto ? content : { ...content, photo: null }),
      )
      const file = new File([blob], `jiyi-${formatDateForFile(new Date(activity.startTime))}.jpg`, { type: blob.type })
      setPoster({ src: await blobToDataURL(blob), file })
    } catch (err) {
      toast.fail(err instanceof Error ? err.message : '分享图生成失败')
    } finally {
      setGenerating(false)
    }
  }

  const typeCfg = getTypeConfig(activity.type)
  const rows = detailRows(activity)

  const handleDelete = () => {
    // 先离开页面再删除，避免删除后瞬间渲染出「记录不存在」；写入失败时 store 已提示，记录仍在
    navigate('/', { replace: true })
    void deleteWithUndo(activity.id)
  }

  const viewUrl = amapViewUrl(activity)
  const navigationUrl = amapNavigationUrl(activity)
  const address = addressText(activity)
  const open = (url: string) => void window.open(url, '_blank', 'noopener,noreferrer')
  const locationActions: Action[] = []
  if (viewUrl) locationActions.push({ key: 'view', text: '在高德地图中查看', onClick: () => open(viewUrl) })
  if (navigationUrl) locationActions.push({ key: 'navigate', text: '导航到这里', onClick: () => open(navigationUrl) })
  if (address) {
    locationActions.push({
      key: 'copy',
      text: '复制地址',
      onClick: async () => {
        if (await copyText(address)) toast.success('已复制', 1200)
        else toast.fail('复制失败，请手动复制')
      },
    })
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
          <Swiper loop={photos.length > 1}>
            {photos.map((src, i) => (
              <Swiper.Item key={i}>
                <button
                  type="button"
                  className="detail-carousel__photo"
                  aria-label={`查看大图，第 ${i + 1} 张，共 ${photos.length} 张`}
                  onClick={() => ImageViewer.Multi.show({ images: photos, defaultIndex: i })}
                >
                  <Image src={src} alt="" width="100%" height="100%" fit="cover" />
                </button>
              </Swiper.Item>
            ))}
          </Swiper>
        ) : (
          <div className="detail-carousel__placeholder">
            <span aria-hidden="true">{typeCfg.icon}</span>
            <p>暂无照片</p>
          </div>
        )}
      </div>

      {/* 信息区 */}
      <div className="detail-info">
        <Tag fill="outline" color="var(--type-ink)" className="type-ink" round style={typeInkStyle(typeCfg.color, typeCfg.bg)}>
          {typeCfg.icon} {typeCfg.label}
        </Tag>
        <h2 className="detail-info__title">{activity.title}</h2>
        <div className="detail-info__meta">
          <div>📅 {formatDateTime(activity.startTime)}</div>
          {address && (
            <button type="button" className="detail-info__location" onClick={() => setLocationSheetVisible(true)}>
              <span className="detail-info__location-text">
                📍 {[activity.locationName, activity.address && `(${activity.address})`].filter(Boolean).join(' ')}
              </span>
              <span className="detail-info__location-action">地图 ›</span>
            </button>
          )}
          {activity.cost !== null && <div>💰 {formatCost(activity.cost)}</div>}
          {activity.companions.length > 0 && (
            <div className="detail-info__labels">
              👥 和
              {activity.companions.map((name) => (
                <button
                  type="button"
                  key={name}
                  className="detail-info__companion"
                  onClick={() => navigate(`/activities?companion=${encodeURIComponent(name)}`)}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
        {rows.length > 0 && (
          <dl className="detail-extra">
            {rows.map((row) => (
              <div key={row.label} className="detail-extra__row">
                <dt>
                  <span aria-hidden="true">{row.icon} </span>
                  {row.label}
                </dt>
                <dd>
                  {row.text}
                  {row.names?.list.map((name) => (
                    <button
                      type="button"
                      key={name}
                      className="detail-info__companion"
                      onClick={() =>
                        navigate(`/activities?${row.names!.field === 'cast' ? 'cast' : 'artist'}=${encodeURIComponent(name)}`)
                      }
                    >
                      {name}
                    </button>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {activity.tags.length > 0 && (
          <div className="detail-info__tags">
            {activity.tags.map((name) => (
              <button
                type="button"
                key={name}
                className="label-chip label-chip--link"
                onClick={() => navigate(`/activities?tag=${encodeURIComponent(name)}`)}
              >
                {labelText(name, 'tags')}
              </button>
            ))}
          </div>
        )}
        {activity.rating > 0 && (
          <div className="detail-info__rating">
            <Rate className="detail-info__rate" value={activity.rating} readOnly />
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

      <ActionSheet
        visible={locationSheetVisible}
        actions={locationActions}
        extra={address}
        cancelText="取消"
        closeOnAction
        onClose={() => setLocationSheetVisible(false)}
      />

      <div className="detail-actions">
        <Button
          color="danger"
          block
          shape="rounded"
          onClick={() => navigate(`/activities/new?from=${encodeURIComponent(activity.id)}`)}
        >
          🔁 再记一次
        </Button>
        <Button
          block
          shape="rounded"
          loading={generating && poster === null}
          loadingText="正在生成"
          onClick={() => void generatePoster(posterOptions)}
        >
          📤 生成分享图
        </Button>
        <Button color="danger" fill="outline" block shape="rounded" onClick={handleDelete}>
          删除记录
        </Button>
      </div>

      <SharePosterPopup poster={poster} alt={`「${activity.title}」分享图`} onClose={() => setPoster(null)}>
        {(activity.note.trim() || activity.companions.length > 0) && (
          <div className="share-poster__options" role="group" aria-label="分享图显示的内容">
            {activity.note.trim() && (
              <label className="share-poster__option">
                <input
                  type="checkbox"
                  checked={posterOptions.note}
                  disabled={generating}
                  onChange={(e) => void generatePoster({ ...posterOptions, note: e.target.checked })}
                />
                显示我的感受
              </label>
            )}
            {activity.companions.length > 0 && (
              <label className="share-poster__option">
                <input
                  type="checkbox"
                  checked={posterOptions.companions}
                  disabled={generating}
                  onChange={(e) => void generatePoster({ ...posterOptions, companions: e.target.checked })}
                />
                显示同行人
              </label>
            )}
          </div>
        )}
      </SharePosterPopup>
    </div>
  )
}
