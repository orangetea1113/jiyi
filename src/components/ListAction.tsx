import { useId, type ReactNode } from 'react'
import { List } from 'antd-mobile'

interface ListActionProps {
  /** 行内的主要文字，也是按钮上的文字 */
  children: ReactNode
  onClick: () => void
  /** 行首标题（如表单里的「活动时间」），读屏时读在按钮文字前面 */
  prefix?: ReactNode
  /** 右侧的补充信息（如条数、当前值），读屏时作为按钮的描述 */
  extra?: ReactNode
  className?: string
}

/**
 * 可点击的列表行。
 *
 * antd-mobile 带 onClick 的 List.Item 渲染成没有 href 的 <a>，键盘聚焦不到、读屏也不当它是按钮。
 * 这里在行里放一个真正的 <button>，用 ::after 把点击区域铺满整行（见 index.css 的 .list-action），
 * 触屏点哪里都一样；键盘可以 Tab 到并按回车 / 空格触发。
 */
export default function ListAction({ children, onClick, prefix, extra, className }: ListActionProps) {
  const id = useId()
  const prefixId = `${id}-prefix`
  const buttonId = `${id}-button`
  const extraId = `${id}-extra`
  return (
    <List.Item
      className={className ? `list-action ${className}` : 'list-action'}
      prefix={prefix !== undefined ? <span id={prefixId}>{prefix}</span> : undefined}
      extra={extra !== undefined ? <span id={extraId}>{extra}</span> : undefined}
      arrowIcon
    >
      <button
        type="button"
        id={buttonId}
        className="list-action__button"
        aria-labelledby={prefix !== undefined ? `${prefixId} ${buttonId}` : undefined}
        aria-describedby={extra !== undefined ? extraId : undefined}
        onClick={onClick}
      >
        {children}
      </button>
    </List.Item>
  )
}
