import type { KeyboardEvent } from 'react'

/**
 * 让非按钮元素（卡片、格子、标签）可以像按钮一样被键盘和读屏使用：
 * 补上 role="button"、可 Tab 聚焦，回车 / 空格触发。
 * 元素内部若还有别的按钮，不要用它（按钮不能嵌套），改为在内部放一个真正的 <button>。
 */
export function pressable(onActivate: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      // 只响应元素自身，避免内部输入框里的回车 / 空格被拦截
      if (e.target !== e.currentTarget) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onActivate()
      }
    },
  }
}
