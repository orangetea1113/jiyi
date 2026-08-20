import { Button, Empty } from 'react-vant'

interface EmptyStateProps {
  text?: string
  actionText?: string
  onAction?: () => void
}

/**
 * 空状态组件：插画占位 + 引导文案 + 行动按钮
 * 对应 04 文档 G6 规范：各页面无数据时展示插画+引导文案+行动按钮
 */
export default function EmptyState({
  text = '还没有足迹？去记录你的第一次线下奇遇吧！',
  actionText = '去记录',
  onAction,
}: EmptyStateProps) {
  return (
    <div className="empty-state">
      <Empty description={text} />
      {onAction && (
        <Button
          type="danger"
          round
          size="small"
          style={{ marginTop: 12 }}
          onClick={onAction}
        >
          {actionText}
        </Button>
      )}
    </div>
  )
}
