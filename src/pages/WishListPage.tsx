import { useNavigate } from 'react-router-dom'
import { Button, SwipeAction } from 'antd-mobile'
import { useWishStore } from '../store/useWishStore'
import { removeWishWithUndo } from '../store/removeWishWithUndo'
import { getTypeConfig } from '../constants/activityTypes'
import { formatDate } from '../utils/date'
import { useBack } from '../hooks/useBack'
import PageNavBar from '../components/PageNavBar'
import EmptyState from '../components/EmptyState'
import type { Wish } from '../types'

/**
 * 想去清单
 * - 新加入的在前；点击编辑，左滑删除（底部提示条可撤销）
 * - 「去过了」：以该项为模板新建记录（/activities/new?wish=<id>），保存后自动从清单移除
 */
export default function WishListPage() {
  const navigate = useNavigate()
  const back = useBack('/profile')
  const wishes = useWishStore((s) => s.wishes)
  const status = useWishStore((s) => s.status)

  return (
    <div className="page page-wishes">
      <PageNavBar title="🔖 想去清单" onBack={back} rightText="添加" onClickRight={() => navigate('/wishes/new')} />

      {status === 'loading' ? (
        <div className="page-loading">加载中...</div>
      ) : wishes.length > 0 ? (
        <>
          <div className="list-summary">共 {wishes.length} 个想去的地方 · 左滑删除</div>
          <div className="card-list">
            {wishes.map((w) => (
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

  return (
    <SwipeAction
      rightActions={[{ key: 'delete', text: '删除', color: 'danger', onClick: () => void removeWishWithUndo(wish.id) }]}
    >
      <div className="record-card wish-card" onClick={() => navigate(`/wishes/${wish.id}/edit`)}>
        <div className="record-card__thumb" style={{ background: typeCfg.bg }}>
          {typeCfg.icon}
        </div>
        <div className="record-card__body">
          <div className="record-card__title">{wish.title}</div>
          {place && <div className="wish-card__line">📍 {place}</div>}
          {wish.note && <div className="wish-card__line wish-card__note">{wish.note}</div>}
          <div className="record-card__meta">
            <span className="record-card__type" style={{ color: typeCfg.color, background: typeCfg.bg }}>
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
        >
          去过了
        </Button>
      </div>
    </SwipeAction>
  )
}
