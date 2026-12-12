import type { ReactNode } from 'react'
import { NavBar } from 'antd-mobile'

interface PageNavBarProps {
  title: ReactNode
  /** 传入则显示「‹ 返回」 */
  onBack?: () => void
  rightText?: ReactNode
  onClickRight?: () => void
}

/** 页面顶部导航栏（统一封装 antd-mobile NavBar，页面不直接依赖组件库） */
export default function PageNavBar({ title, onBack, rightText, onClickRight }: PageNavBarProps) {
  return (
    <NavBar
      className="page-nav-bar"
      back={onBack ? '返回' : null}
      backIcon={onBack ? undefined : false}
      onBack={onBack}
      right={
        rightText ? (
          <button type="button" className="page-nav-bar__right" onClick={onClickRight}>
            {rightText}
          </button>
        ) : null
      }
    >
      {title}
    </NavBar>
  )
}
