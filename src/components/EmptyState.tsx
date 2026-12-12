import { Button } from 'antd-mobile'

interface EmptyStateProps {
  text?: string
  actionText?: string
  onAction?: () => void
}

/**
 * 空状态组件：图标 + 引导文案 + 行动按钮
 * 对应 04 文档 G6 规范：各页面无数据时展示插画+引导文案+行动按钮
 */
export default function EmptyState({
  text = '还没有足迹？去记录你的第一次线下奇遇吧！',
  actionText = '去记录',
  onAction,
}: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">🗒️</div>
      <p className="empty-state__text">{text}</p>
      {onAction && (
        <Button color="danger" shape="rounded" size="small" onClick={onAction}>
          {actionText}
        </Button>
      )}
    </div>
  )
}
