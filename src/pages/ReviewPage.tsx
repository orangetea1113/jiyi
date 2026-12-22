import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Rate } from 'antd-mobile'
import { useActivityStore } from '../store/useActivityStore'
import { useBack } from '../hooks/useBack'
import { usePhotoUrls } from '../hooks/usePhotoUrls'
import { getPhotoUrl } from '../store/photos'
import { formatDate } from '../utils/date'
import { formatAmount, formatCost } from '../utils/cost'
import { availableYears, buildYearReview, defaultReviewYear } from '../utils/yearReview'
import PageNavBar from '../components/PageNavBar'
import EmptyState from '../components/EmptyState'
import MonthlyChart from '../components/MonthlyChart'
import SharePosterPopup, { type Poster } from '../components/SharePosterPopup'
import { blobToDataURL, posterContent, renderPoster } from '../utils/reviewPoster'
import { toast } from '../utils/toast'

/**
 * 年度回顾（从「我的」进入，懒加载）
 *
 * 年份保存在 URL（?year=），缺省或无效时取默认年份（今年有记录看今年，否则看最近一年）。
 * 统计逻辑在 utils/yearReview.ts，本页只负责展示与跳转。
 */
export default function ReviewPage() {
  const navigate = useNavigate()
  const back = useBack('/profile')
  const [params, setParams] = useSearchParams()
  const activities = useActivityStore((s) => s.activities)

  const years = useMemo(() => availableYears(activities), [activities])
  const rawYear = Number(params.get('year'))
  const year = years.includes(rawYear) ? rawYear : defaultReviewYear(activities)
  const review = useMemo(() => buildYearReview(activities, year), [activities, year])

  const [poster, setPoster] = useState<Poster | null>(null)
  const [generating, setGenerating] = useState(false)

  const generatePoster = async () => {
    if (generating || review.total === 0) return
    setGenerating(true)
    try {
      const content = posterContent(review)
      // 照片引用 → 可绘制的 URL（照片库中已不存在的跳过）
      const photoUrls = await Promise.all(content.photos.map((ref) => getPhotoUrl(ref, 'full')))
      content.photos = photoUrls.filter((url): url is string => Boolean(url))
      const blob = await renderPoster(content).catch((err: unknown) => {
        // 个别浏览器（老版 Safari）画过 SVG 图片后画布被标记为不可导出：去掉照片再生成一次
        if (err instanceof DOMException && err.name === 'SecurityError') return renderPoster({ ...content, photos: [] })
        throw err
      })
      const file = new File([blob], `jiyi-${year}-review.jpg`, { type: blob.type })
      setPoster({ src: await blobToDataURL(blob), file })
    } catch (err) {
      toast.fail(err instanceof Error ? err.message : '分享图生成失败')
    } finally {
      setGenerating(false)
    }
  }

  const selectYear = (y: number) => {
    setParams({ year: String(y) }, { replace: true })
    window.scrollTo({ top: 0 })
  }

  const busiest = review.busiestMonths.map((m) => `${m + 1}月`).join('、')
  const maxTypeCount = review.types[0]?.count ?? 1
  const weekendPct = Math.round(review.weekendShare * 100)
  const photoWallUrls = usePhotoUrls(
    review.photos.map((p) => p.src),
    'thumb',
  )

  return (
    <div className="page page-review">
      <PageNavBar
        title="年度回顾"
        onBack={back}
        rightText={review.total > 0 ? '分享' : undefined}
        onClickRight={generatePoster}
      />

      {years.length > 1 && (
        <div className="review-years" role="tablist" aria-label="选择年份">
          {years.map((y) => (
            <button
              type="button"
              key={y}
              role="tab"
              aria-selected={y === year}
              className={`type-pill ${y === year ? 'active' : ''}`}
              onClick={() => selectYear(y)}
            >
              {y}
            </button>
          ))}
        </div>
      )}

      {review.total === 0 ? (
        <EmptyState text={`${year} 年还没有记录，去记录第一场活动吧！`} onAction={() => navigate('/activities/new')} />
      ) : (
        <div className="review-body">
          <section className="review-hero">
            <div className="review-hero__label">{year} 年，你一共记录了</div>
            <div className="review-hero__value">
              {review.total}
              <span className="review-hero__unit">场线下活动</span>
            </div>
          </section>

          <div className="review-kpis">
            <Kpi label="城市" value={review.cities} />
            <Kpi label="省份" value={review.provinces} />
            <Kpi label="地点" value={review.places} />
          </div>

          <ReviewCard title="每月场次">
            <MonthlyChart values={review.monthly} highlight={review.busiestMonths} />
            <p className="review-card__caption">
              最忙的是 {busiest}
              {review.busiestMonths.length > 1 ? '，各' : '，共'} {review.busiestCount} 场
            </p>
          </ReviewCard>

          <ReviewCard title="活动类型">
            <div className="review-types">
              {review.types.map((t) => (
                <button
                  type="button"
                  key={t.value}
                  className="review-types__row"
                  onClick={() => navigate(`/activities?type=${t.value}&year=${year}`)}
                >
                  <span className="review-types__label">
                    {t.icon} {t.label}
                  </span>
                  <span className="review-types__track">
                    <span className="review-types__bar" style={{ width: `${(t.count / maxTypeCount) * 100}%` }} />
                  </span>
                  <span className="review-types__count">{t.count}</span>
                </button>
              ))}
            </div>
          </ReviewCard>

          {review.cost.count > 0 && (
            <ReviewCard title="花费">
              <div className="review-cost">
                <span className="review-cost__total">{formatAmount(review.cost.total)}</span>
                <span className="review-cost__sub">
                  平均每场 {formatAmount(review.cost.average)} · {review.cost.count} 场填写了花费
                </span>
              </div>
              <div className="review-types">
                {review.cost.types.map((t) => (
                  <div key={t.value} className="review-types__row review-types__row--amount">
                    <span className="review-types__label">
                      {t.icon} {t.label}
                    </span>
                    <span className="review-types__track">
                      <span
                        className="review-types__bar"
                        style={{ width: `${(t.total / Math.max(review.cost.types[0].total, 1)) * 100}%` }}
                      />
                    </span>
                    <span className="review-types__count">{formatAmount(t.total)}</span>
                  </div>
                ))}
              </div>
              {review.cost.max && (
                <ul className="review-facts review-cost__facts">
                  <Fact icon="💰" label="最贵一场" onClick={() => navigate(`/activities/${review.cost.max!.id}`)}>
                    {review.cost.max.title}
                    <span className="review-facts__sub">{formatCost(review.cost.max.cost!)}</span>
                  </Fact>
                </ul>
              )}
            </ReviewCard>
          )}

          <ReviewCard title="年度之最">
            <ul className="review-facts">
              {review.topPlace && (
                <Fact
                  icon="📍"
                  label="最常去"
                  onClick={() => {
                    const p = new URLSearchParams({ location: review.topPlace!.name, year: String(year) })
                    if (review.topPlace!.coord) p.set('coord', review.topPlace!.coord)
                    navigate(`/activities?${p}`)
                  }}
                >
                  {review.topPlace.name}
                  <span className="review-facts__sub">去了 {review.topPlace.count} 次</span>
                </Fact>
              )}
              {review.topRated.map((a, i) => (
                <Fact key={a.id} icon="⭐" label={i === 0 ? '评分最高' : ''} onClick={() => navigate(`/activities/${a.id}`)}>
                  {a.title}
                  <Rate className="review-facts__rate" value={a.rating} readOnly />
                </Fact>
              ))}
              {review.first && (
                <Fact icon="🌱" label="第一场" onClick={() => navigate(`/activities/${review.first!.id}`)}>
                  {review.first.title}
                  <span className="review-facts__sub">{formatDate(review.first.startTime)}</span>
                </Fact>
              )}
              {review.last && (
                <Fact icon="🏁" label="最近一场" onClick={() => navigate(`/activities/${review.last!.id}`)}>
                  {review.last.title}
                  <span className="review-facts__sub">{formatDate(review.last.startTime)}</span>
                </Fact>
              )}
              {review.topCompanion && (
                <Fact
                  icon="👥"
                  label="最常同行"
                  onClick={() =>
                    navigate(`/activities?companion=${encodeURIComponent(review.topCompanion!.name)}&year=${year}`)
                  }
                >
                  {review.topCompanion.name}
                  <span className="review-facts__sub">一起去了 {review.topCompanion.count} 次</span>
                </Fact>
              )}
              {review.topTag && (
                <Fact
                  icon="🏷️"
                  label="常用标签"
                  onClick={() => navigate(`/activities?tag=${encodeURIComponent(review.topTag!.name)}&year=${year}`)}
                >
                  #{review.topTag.name}
                  <span className="review-facts__sub">用了 {review.topTag.count} 次</span>
                </Fact>
              )}
              <Fact icon="📆" label="周末出门">
                {weekendPct}% 的活动在周末
                <span className="review-facts__sub">
                  {weekendPct >= 60 ? '周末出动型' : weekendPct <= 40 ? '工作日也不闲着' : '周末工作日都安排上了'}
                </span>
              </Fact>
            </ul>
          </ReviewCard>

          {review.newProvinces.length > 0 && (
            <ReviewCard title={`新点亮 ${review.newProvinces.length} 个省份`}>
              <div className="review-provinces">
                {review.newProvinces.map((p) => (
                  <span key={p.name} className="review-provinces__item">
                    {p.name}
                    <span className="review-provinces__count">{p.count} 场</span>
                  </span>
                ))}
              </div>
              <button type="button" className="review-card__link" onClick={() => navigate('/map')}>
                去足迹地图看看 ›
              </button>
            </ReviewCard>
          )}

          {review.photos.length > 0 && (
            <ReviewCard title="照片墙">
              <div className="review-photos">
                {review.photos.map((p, i) => (
                  <button
                    type="button"
                    key={p.activityId}
                    className="review-photos__item"
                    style={photoWallUrls[i] ? { backgroundImage: `url("${photoWallUrls[i]}")` } : undefined}
                    aria-label={p.title}
                    onClick={() => navigate(`/activities/${p.activityId}`)}
                  />
                ))}
              </div>
            </ReviewCard>
          )}

          <Button block shape="rounded" color="primary" loading={generating} loadingText="正在生成" onClick={generatePoster}>
            生成分享图
          </Button>
        </div>
      )}

      <SharePosterPopup poster={poster} onClose={() => setPoster(null)} />
    </div>
  )
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <div className="review-kpi">
      <div className="review-kpi__value">{value}</div>
      <div className="review-kpi__label">{label}</div>
    </div>
  )
}

function ReviewCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="review-card">
      <h2 className="review-card__title">{title}</h2>
      {children}
    </section>
  )
}

function Fact({ icon, label, onClick, children }: { icon: string; label: string; onClick?: () => void; children: ReactNode }) {
  const body = (
    <>
      <span className="review-facts__icon" aria-hidden="true">{icon}</span>
      <span className="review-facts__label">{label}</span>
      <span className="review-facts__main">{children}</span>
      {onClick && <span className="review-facts__arrow" aria-hidden="true">›</span>}
    </>
  )
  return (
    <li>
      {onClick ? (
        <button type="button" className="review-facts__row" onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className="review-facts__row">{body}</div>
      )}
    </li>
  )
}
