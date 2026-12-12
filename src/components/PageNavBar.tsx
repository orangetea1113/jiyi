import type { ReactNode } from 'react'
import { NavBar } from 'react-vant'

interface PageNavBarProps {
  title: ReactNode
  /** 传入则显示「‹ 返回」 */
  onBack?: () => void
  rightText?: ReactNode
  onClickRight?: () => void
}

/**
 * 页面顶部导航栏（统一封装 react-vant NavBar）
 *
 * ⚠️ 不要直接给 NavBar 传 `leftArrow`（即 leftArrow={true}）：
 * NavBar 内部会对 leftArrow 调用 React.cloneElement，它的默认值是箭头图标元素；
 * 传 true 会覆盖默认值，React 19 下 cloneElement(true) 产生 type 为 undefined 的元素，
 * 生产构建直接白屏（Minified React error #130）。
 * 其 mergeProps 以 hasOwnProperty 判断，leftArrow={undefined} 同样会覆盖默认值，
 * 所以这里只在需要隐藏时显式传 false，需要箭头时不传该属性。
 */
export default function PageNavBar({ title, onBack, rightText, onClickRight }: PageNavBarProps) {
  const leftProps = onBack ? { leftText: '返回', onClickLeft: onBack } : { leftArrow: false }
  return (
    <NavBar title={title} {...leftProps} rightText={rightText} onClickRight={onClickRight} />
  )
}
