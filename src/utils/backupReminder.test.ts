import { describe, expect, it, vi } from 'vitest'
import { makeActivity } from '../test/factories'
import {
  BACKUP_INTERVAL_DAYS,
  BACKUP_PENDING_MAX,
  describeLastBackup,
  FIRST_BACKUP_MIN_RECORDS,
  getBackupReminder,
  getBackupState,
  loadBackupState,
  markBackedUp,
  snoozeBackupReminder,
  SNOOZE_DAYS,
  subscribeBackupState,
  type BackupState,
} from './backupReminder'

const DAY = 24 * 3600_000
const NOW = 1000 * DAY
const never: BackupState = { lastBackupAt: null, snoozedUntil: null }
const records = (n: number, updatedAt = NOW - DAY) =>
  Array.from({ length: n }, () => makeActivity({ updatedAt }))

describe('是否提醒备份', () => {
  it('从未备份：自己的记录达到门槛才提醒，示例记录不计入', () => {
    const demo = makeActivity({ id: 'mock-1' })
    expect(getBackupReminder([...records(FIRST_BACKUP_MIN_RECORDS - 1), demo], never, NOW)).toBeNull()
    expect(getBackupReminder(records(FIRST_BACKUP_MIN_RECORDS), never, NOW)).toEqual({
      pending: FIRST_BACKUP_MIN_RECORDS,
      lastBackupAt: null,
    })
  })

  it('备份过：之后没有改动不提醒，哪怕隔了很久', () => {
    const last = NOW - 100 * DAY
    expect(getBackupReminder(records(5, last - 1), { lastBackupAt: last, snoozedUntil: null }, NOW)).toBeNull()
  })

  it('备份过：有改动且满间隔天数才提醒', () => {
    const state = (daysAgo: number): BackupState => ({ lastBackupAt: NOW - daysAgo * DAY, snoozedUntil: null })
    const list = [...records(2, NOW - 200 * DAY), makeActivity({ updatedAt: NOW - 1000 })]
    expect(getBackupReminder(list, state(BACKUP_INTERVAL_DAYS - 1), NOW)).toBeNull()
    expect(getBackupReminder(list, state(BACKUP_INTERVAL_DAYS), NOW)).toEqual({
      pending: 1,
      lastBackupAt: NOW - BACKUP_INTERVAL_DAYS * DAY,
    })
  })

  it('备份过：改动累计达到上限时不论间隔都提醒', () => {
    const state: BackupState = { lastBackupAt: NOW - DAY, snoozedUntil: null }
    expect(getBackupReminder(records(BACKUP_PENDING_MAX - 1, NOW - 1000), state, NOW)).toBeNull()
    expect(getBackupReminder(records(BACKUP_PENDING_MAX, NOW - 1000), state, NOW)?.pending).toBe(BACKUP_PENDING_MAX)
  })

  it('稍后提醒期间不提醒，过期后恢复', () => {
    const list = records(FIRST_BACKUP_MIN_RECORDS)
    expect(getBackupReminder(list, { lastBackupAt: null, snoozedUntil: NOW + 1 }, NOW)).toBeNull()
    expect(getBackupReminder(list, { lastBackupAt: null, snoozedUntil: NOW }, NOW)).not.toBeNull()
  })
})

describe('备份状态读写', () => {
  it('没有或内容无效时视为从未备份', () => {
    expect(loadBackupState()).toEqual(never)
    localStorage.setItem('ji-yi-backup', '{"lastBackupAt":"x","snoozedUntil":-1}')
    expect(loadBackupState()).toEqual(never)
    localStorage.setItem('ji-yi-backup', 'not json')
    expect(loadBackupState()).toEqual(never)
  })

  it('稍后提醒推迟 7 天；导出后记下时间并取消推迟', () => {
    snoozeBackupReminder(NOW)
    expect(loadBackupState()).toEqual({ lastBackupAt: null, snoozedUntil: NOW + SNOOZE_DAYS * DAY })

    markBackedUp(NOW + 5)
    expect(loadBackupState()).toEqual({ lastBackupAt: NOW + 5, snoozedUntil: null })
    expect(getBackupState()).toEqual({ lastBackupAt: NOW + 5, snoozedUntil: null })
  })

  it('写入后通知订阅者，快照随之更新', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeBackupState(listener)
    const before = getBackupState()

    markBackedUp(NOW)
    expect(listener).toHaveBeenCalledOnce()
    expect(getBackupState()).not.toBe(before)
    expect(getBackupState()).toBe(getBackupState()) // 未变化时返回同一个对象

    unsubscribe()
    snoozeBackupReminder(NOW)
    expect(listener).toHaveBeenCalledOnce()
  })

  it('上次备份时间的描述', () => {
    expect(describeLastBackup(null, NOW)).toBe('从未备份')
    const at = (d: number, h: number) => new Date(2026, 7, d, h).getTime()
    expect(describeLastBackup(at(15, 1), at(15, 23))).toBe('今天')
    expect(describeLastBackup(at(14, 23), at(15, 1))).toBe('昨天')
    expect(describeLastBackup(at(12, 9), at(15, 8))).toBe('3 天前')
  })
})
