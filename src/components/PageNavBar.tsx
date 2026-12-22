import type { ReactNode } from 'react'

interface PageNavBarProps {
  title: ReactNode
  /** 传入则显示「‹ 返回」 */
  onBack?: () => void
  rightText?: ReactNode
  onClickRight?: () => void
}

/**
 * 页面顶部导航栏
 *
 * 外观沿用 antd-mobile NavBar，但不用它的组件：它的返回区是带 role="button" 却无名称的 div，
 * 「返回」文字又被 aria-hidden，读屏读不出、键盘也聚焦不到。这里返回用真正的 <button>，
 * 标题是页面的 <h1>。
 */
export default function PageNavBar({ title, onBack, rightText, onClickRight }: PageNavBarProps) {
  return (
    <header className="page-nav-bar">
      <div className="page-nav-bar__side">
        {onBack && (
          <button type="button" className="page-nav-bar__back" onClick={onBack}>
            <svg className="page-nav-bar__back-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            返回
          </button>
        )}
      </div>
      <h1 className="page-nav-bar__title">{title}</h1>
      <div className="page-nav-bar__side page-nav-bar__side--right">
        {rightText && (
          <button type="button" className="page-nav-bar__right" onClick={onClickRight}>
            {rightText}
          </button>
        )}
      </div>
    </header>
  )
}
