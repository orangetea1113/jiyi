import { isDemoActivity } from '../data/mockData'
import type { Activity } from '../types'

/**
 * 备份提醒
 *
 * 数据只存在本机浏览器中，清除网站数据或换手机就会丢失。导出备份后记下时间，
 * 之后有了足够多的新增 / 修改，或隔得足够久，就在「我的」页提醒用户再导出一次。
 *
 * 状态保存在本机 localStorage：读写失败（隐私模式等）时视为从未备份、未推迟，不影响使用。
 */
const STORAGE_KEY = 'ji-yi-backup'

const DAY = 24 * 3600_000
/** 从未备份：自己的记录达到这么多条时提醒 */
export const FIRST_BACKUP_MIN_RECORDS = 3
/** 备份过：之后有改动、且距上次备份满这么多天时提醒 */
export const BACKUP_INTERVAL_DAYS = 30
/** 备份过：之后改动的记录达到这么多条时，不论隔了多久都提醒 */
export const BACKUP_PENDING_MAX = 20
/** 点「稍后」推迟的天数 */
export const SNOOZE_DAYS = 7

export interface BackupState {
  /** 上次导出备份的时间 */
  lastBackupAt: number | null
  /** 「稍后提醒」：在此之前不提醒 */
  snoozedUntil: number | null
}

export interface BackupReminder {
  /** 上次备份之后新增或修改的记录数（从未备份时为全部自己的记录） */
  pending: number
  lastBackupAt: number | null
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

export function loadBackupState(): BackupState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown> | null
    return {
      lastBackupAt: isTime(raw?.lastBackupAt) ? raw.lastBackupAt : null,
      snoozedUntil: isTime(raw?.snoozedUntil) ? raw.snoozedUntil : null,
    }
  } catch {
    return { lastBackupAt: null, snoozedUntil: null }
  }
}

// ── 订阅（useSyncExternalStore）：本页写入与其它标签页的修改（storage 事件）都会通知 ──
const listeners = new Set<() => void>()
let snapshot: BackupState | null = null

export function getBackupState(): BackupState {
  snapshot ??= loadBackupState()
  return snapshot
}

function changed() {
  snapshot = null
  listeners.forEach((l) => l())
}

const onStorage = (e: StorageEvent) => {
  if (e.key === STORAGE_KEY || e.key === null) changed()
}

export function subscribeBackupState(listener: () => void) {
  if (listeners.size === 0 && typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

function save(state: BackupState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // 忽略：见文件头说明
  }
  changed()
}

/** 导出备份成功：记下时间，并取消「稍后提醒」 */
export function markBackedUp(now = Date.now()) {
  save({ lastBackupAt: now, snoozedUntil: null })
}

/** 「稍后提醒」：SNOOZE_DAYS 天内不再提醒 */
export function snoozeBackupReminder(now = Date.now()) {
  save({ ...loadBackupState(), snoozedUntil: now + SNOOZE_DAYS * DAY })
}

/** 是否需要提醒备份；不需要时返回 null */
export function getBackupReminder(
  activities: readonly Activity[],
  { lastBackupAt, snoozedUntil }: BackupState,
  now = Date.now(),
): BackupReminder | null {
  if (snoozedUntil !== null && now < snoozedUntil) return null
  const own = activities.filter((a) => !isDemoActivity(a))

  if (lastBackupAt === null) {
    return own.length >= FIRST_BACKUP_MIN_RECORDS ? { pending: own.length, lastBackupAt } : null
  }
  const pending = own.filter((a) => a.updatedAt > lastBackupAt).length
  if (pending === 0) return null
  const due = now - lastBackupAt >= BACKUP_INTERVAL_DAYS * DAY || pending >= BACKUP_PENDING_MAX
  return due ? { pending, lastBackupAt } : null
}

const startOfDay = (ts: number) => new Date(ts).setHours(0, 0, 0, 0)

/** 「今天」/「昨天」/「3 天前」/「从未备份」（按本地日历日计算） */
export function describeLastBackup(lastBackupAt: number | null, now = Date.now()): string {
  if (lastBackupAt === null) return '从未备份'
  // round：跨夏令时切换的两天之间相差 23 / 25 小时
  const days = Math.round((startOfDay(now) - startOfDay(lastBackupAt)) / DAY)
  if (days <= 0) return '今天'
  return days === 1 ? '昨天' : `${days} 天前`
}
