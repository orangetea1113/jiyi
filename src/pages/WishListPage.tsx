import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, SwipeAction } from 'antd-mobile'
import { useWishStore } from '../store/useWishStore'
import { removeWishWithUndo } from '../store/removeWishWithUndo'
import { getTypeConfig, typeInkStyle } from '../constants/activityTypes'
import { formatDate } from '../utils/date'
import { countDueSoon, deadlineState, deadlineText, sortWishes } from '../utils/wish'
import { useBack } from '../hooks/useBack'
import PageNavBar from '../components/PageNavBar'
import EmptyState from '../components/EmptyState'
import type { Wish } from '../types'

/**
 * 想去清单
 * - 排序：快截止的在前，没有截止日期的按加入时间（新的在前），已结束的在最后（见 utils/wish 的 sortWishes）
 * - 7 天内截止的标红；点击编辑，左滑删除（底部提示条可撤销）
 * - 「去过了」：以该项为模板新建记录（/activities/new?wish=<id>），保存后自动从清单移除
 */
export default function WishListPage() {
  const navigate = useNavigate()
  const back = useBack('/profile')
  const wishes = useWishStore((s) => s.wishes)
  const status = useWishStore((s) => s.status)
  const sorted = useMemo(() => sortWishes(wishes), [wishes])
  const dueSoon = countDueSoon(wishes)

  return (
    <div className="page page-wishes">
      <PageNavBar title="🔖 想去清单" onBack={back} rightText="添加" onClickRight={() => navigate('/wishes/new')} />

      {status === 'loading' ? (
        <div className="page-loading">加载中...</div>
      ) : wishes.length > 0 ? (
        <>
          <div className="list-summary">
            共 {wishes.length} 个想去的地方
            {dueSoon > 0 && <span className="wish-summary__soon"> · {dueSoon} 个 7 天内截止</span>} · 左滑删除
          </div>
          <div className="card-list">
            {sorted.map((w) => (
              <WishCard key={w.id} wish={w} />
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          text={status === 'error' ? '无法读取想去清单' : '还没有想去的地方，看到感兴趣的展览、演出先记下来吧'}
          actionText="添加"
          onAction={status === 'error' ? undefined : () => navigate('/wishes/new')}
        />
      )}
    </div>
  )
}

/** 加入时间：今天 / 8月5日 / 2025年8月5日 */
function addedText(ts: number, now = new Date()) {
  const d = new Date(ts)
  if (d.toDateString() === now.toDateString()) return '今天加入'
  const day = formatDate(ts)
  return `${d.getFullYear() === now.getFullYear() ? day : `${d.getFullYear()}年${day}`}加入`
}

function WishCard({ wish }: { wish: Wish }) {
  const navigate = useNavigate()
  const typeCfg = getTypeConfig(wish.type)
  const place = [wish.locationName, wish.city].filter(Boolean).join(' · ')
  const edit = () => navigate(`/wishes/${wish.id}/edit`)
  const deadline = deadlineState(wish)
  const soon = deadline.kind === 'soon' || deadline.kind === 'today'

  return (
    <SwipeAction
      rightActions={[{ key: 'delete', text: '删除', color: 'danger', onClick: () => void removeWishWithUndo(wish.id) }]}
    >
      {/* 整张卡片可点（触屏方便）；键盘与读屏通过标题按钮进入编辑，卡片里还有「去过了」按钮，不能整体做成按钮 */}
      <div className={`record-card wish-card${deadline.kind === 'ended' ? ' wish-card--ended' : ''}`} onClick={edit}>
        <div className="record-card__thumb" style={{ background: typeCfg.bg }} aria-hidden="true">
          {typeCfg.icon}
        </div>
        <div className="record-card__body">
          <button
            type="button"
            className="record-card__title wish-card__title"
            onClick={(e) => {
              e.stopPropagation()
              edit()
            }}
          >
            {wish.title}
          </button>
          {deadline.kind !== 'none' && (
            <div className={`wish-card__deadline${soon ? ' wish-card__deadline--soon' : ''}`}>
              ⏰ {deadlineText(wish)}
            </div>
          )}
          {place && <div className="wish-card__line">📍 {place}</div>}
          {wish.note && <div className="wish-card__line wish-card__note">{wish.note}</div>}
          <div className="record-card__meta">
            <span className="record-card__type type-ink" style={{ ...typeInkStyle(typeCfg.color, typeCfg.bg), background: typeCfg.bg }}>
              {typeCfg.icon} {typeCfg.label}
            </span>
            <span>{addedText(wish.createdAt)}</span>
          </div>
        </div>
        <Button
          className="wish-card__done"
          size="mini"
          color="danger"
          fill="outline"
          shape="rounded"
          onClick={(e) => {
            e.stopPropagation()
            navigate(`/activities/new?wish=${encodeURIComponent(wish.id)}`)
          }}
          aria-label={`去过了：${wish.title}`}
        >
          去过了
        </Button>
      </div>
    </SwipeAction>
  )
}
