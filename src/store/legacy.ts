import type { Activity } from '../types'
import { MOCK_ACTIVITIES } from '../data/mockData'

/**
 * 旧版存储（zustand persist + localStorage）的一次性迁移。
 * 首次以 IndexedDB 启动时读取，写入成功后清除。
 */
const LEGACY_KEY = 'ji-yi-store'

interface LegacyPayload {
  state?: { activities?: Partial<Activity>[] }
  version?: number
}

/** 读取旧版数据并按旧版本号补齐字段；没有旧数据或解析失败时返回 null */
export function readLegacyStore(): Activity[] | null {
  let payload: LegacyPayload
  try {
    const raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    payload = JSON.parse(raw) as LegacyPayload
  } catch (err) {
    console.error('[legacy] 旧数据读取失败', err)
    return null
  }

  const old = payload.state?.activities
  if (!Array.isArray(old)) return null

  if ((payload.version ?? 0) < 2) {
    // v2 新增 province/city，并扩充了多城市 Mock：用户记录补字段，旧 Mock 换成新版
    const userRecords = old
      .filter((a) => !String(a.id ?? '').startsWith('mock-'))
      .map((a) => ({ ...a, province: a.province ?? null, city: a.city ?? null }) as Activity)
    return [...userRecords, ...MOCK_ACTIVITIES]
  }
  return old as Activity[]
}

export function clearLegacyStore(): void {
  try {
    localStorage.removeItem(LEGACY_KEY)
  } catch {
    // 清理失败不影响使用：之后不会再读取旧数据
  }
}
