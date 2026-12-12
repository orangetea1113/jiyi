import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

/**
 * 安全返回：有应用内历史时后退一步，否则跳到 fallback。
 *
 * 直接 navigate(-1) 的问题：用户通过分享链接/刷新直接打开子页面时，
 * 浏览器历史里没有本应用的上一页，后退会直接离开应用。
 * React Router 会在 history.state.idx 中记录当前位于应用内历史的第几条。
 */
export function useBack(fallback = '/') {
  const navigate = useNavigate()
  return useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }, [navigate, fallback])
}
