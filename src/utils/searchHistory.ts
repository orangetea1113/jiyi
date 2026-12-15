/**
 * 搜索历史（仅保存在本机 localStorage，最近的在前）
 *
 * 读写失败（隐私模式、存储被禁用、内容被篡改）时静默降级为空历史：搜索历史不是关键数据，不打扰用户。
 */
const STORAGE_KEY = 'ji-yi-search-history'
export const MAX_SEARCH_HISTORY = 8
const MAX_QUERY_LENGTH = 50

export function loadSearchHistory(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter((q): q is string => typeof q === 'string' && q.trim() !== '').slice(0, MAX_SEARCH_HISTORY)
  } catch {
    return []
  }
}

function save(list: string[]) {
  try {
    if (list.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 忽略：见文件头说明
  }
}

/** 记录一次搜索：去掉首尾和多余空白，重复的移到最前；返回更新后的列表 */
export function addSearchHistory(query: string): string[] {
  const q = query.trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY_LENGTH)
  const list = loadSearchHistory()
  if (!q) return list
  const next = [q, ...list.filter((item) => item !== q)].slice(0, MAX_SEARCH_HISTORY)
  save(next)
  return next
}

export function clearSearchHistory(): void {
  save([])
}
