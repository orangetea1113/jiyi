/**
 * 外观：跟随系统 / 浅色 / 深色
 *
 * 偏好存在 localStorage（key：ji-yi-theme），不随备份导出。
 * 生效方式是在 <html> 上设置 data-prefers-color-scheme（antd-mobile 的深色主题与 index.css 的深色变量都依据它）。
 * index.html 里有一段内联脚本在首屏渲染前先设置一次，避免深色模式下闪白；这里的逻辑须与之保持一致。
 */

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'ji-yi-theme'
export const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]
/** 浏览器顶栏 / 状态栏颜色：浅色为品牌红，深色与页面背景一致 */
export const THEME_COLORS: Record<ResolvedTheme, string> = { light: '#ee0a24', dark: '#0d0d0d' }

const DARK_QUERY = '(prefers-color-scheme: dark)'

const isPreference = (v: unknown): v is ThemePreference => v === 'system' || v === 'light' || v === 'dark'

export function loadThemePreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    return isPreference(v) ? v : 'system'
  } catch {
    return 'system'
  }
}

export const resolveTheme = (pref: ThemePreference, systemDark: boolean): ResolvedTheme =>
  pref === 'system' ? (systemDark ? 'dark' : 'light') : pref

const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(DARK_QUERY) : null)
const systemPrefersDark = () => media()?.matches ?? false

export interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
}

let snapshot: ThemeState | null = null
const listeners = new Set<() => void>()

function compute(): ThemeState {
  const preference = loadThemePreference()
  return { preference, resolved: resolveTheme(preference, systemPrefersDark()) }
}

/** 把主题应用到页面 */
function apply(theme: ResolvedTheme) {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute('data-prefers-color-scheme', theme)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
}

/** 重新读取偏好与系统设置；有变化时应用并通知订阅者 */
function refresh() {
  const next = compute()
  if (snapshot && snapshot.preference === next.preference && snapshot.resolved === next.resolved) return
  snapshot = next
  apply(next.resolved)
  listeners.forEach((l) => l())
}

export function getThemeState(): ThemeState {
  snapshot ??= compute()
  return snapshot
}

export function setThemePreference(pref: ThemePreference) {
  try {
    if (pref === 'system') localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, pref)
  } catch {
    // 存储不可用（如部分隐私模式）：本次会话内仍然生效
    snapshot = { preference: pref, resolved: resolveTheme(pref, systemPrefersDark()) }
    apply(snapshot.resolved)
    listeners.forEach((l) => l())
    return
  }
  refresh()
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let initialized = false

/** 启动时调用：应用当前主题，并监听系统深浅色切换与其它标签页的修改 */
export function initTheme() {
  snapshot = compute()
  apply(snapshot.resolved)
  if (initialized || typeof window === 'undefined') return
  initialized = true
  media()?.addEventListener('change', refresh)
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY || e.key === null) refresh()
  })
}
