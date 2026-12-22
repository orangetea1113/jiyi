import { useEffect, type RefObject } from 'react'

/**
 * antd-mobile 的 Input / TextArea 只转发少数 aria 属性（TextArea 连 aria-label 都不转发），
 * 这里通过 ref 直接写到原生元素上。值为 undefined 时移除该属性。
 */
export function useNativeAttrs(
  ref: RefObject<{ nativeElement: HTMLElement | null } | null>,
  attrs: Record<string, string | undefined>,
) {
  const key = JSON.stringify(attrs)
  useEffect(() => {
    const el = ref.current?.nativeElement
    if (!el) return
    for (const [name, value] of Object.entries(JSON.parse(key) as Record<string, string | undefined>)) {
      if (value === undefined) el.removeAttribute(name)
      else el.setAttribute(name, value)
    }
  })
}
