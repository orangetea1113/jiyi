import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Activity } from '../types'

/**
 * IndexedDB 持久化层
 *
 * 为什么不用 localStorage：配额通常仅 5MB，照片（base64）存二三十张就满；
 * 且每次修改都要把整个 store 序列化重写。这里每条记录单独存一行（keyPath = id），
 * 增删改只写涉及的记录，容量取决于磁盘空间（通常数百 MB 以上）。
 *
 * 升级数据结构：提高 DB_VERSION，在 upgrade 中按 oldVersion 逐级迁移，
 * 不要用 Mock 覆盖用户数据。
 */
const DB_NAME = 'ji-yi'
const DB_VERSION = 1

interface JiYiDB extends DBSchema {
  activities: { key: string; value: Activity }
  /**
   * 元信息，如 initialized：是否已完成首次初始化（写入 Mock 或迁移旧数据）；
   * draft:new：新建记录的未保存草稿
   */
  meta: { key: string; value: unknown }
}

let dbPromise: Promise<IDBPDatabase<JiYiDB>> | null = null

function getDB(): Promise<IDBPDatabase<JiYiDB>> {
  dbPromise ??= openDB<JiYiDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('activities', { keyPath: 'id' })
        db.createObjectStore('meta')
      }
    },
    // 其它标签页打开了更高版本：主动关闭连接，让对方的升级得以进行
    blocking() {
      void dbPromise?.then((db) => db.close())
      dbPromise = null
    },
  }).catch((err) => {
    dbPromise = null
    throw err
  })
  return dbPromise
}

export async function isInitialized(): Promise<boolean> {
  return Boolean(await (await getDB()).get('meta', 'initialized'))
}

export async function loadActivities(): Promise<Activity[]> {
  return (await getDB()).getAll('activities')
}

/** 在一个事务中写入 / 删除若干记录（全部成功或全部失败） */
export async function saveActivities(put: Activity[], remove: string[] = []): Promise<void> {
  const tx = (await getDB()).transaction('activities', 'readwrite')
  // 单项请求的 Promise 也要一起等待，否则事务中止时会产生未处理的 rejection
  await Promise.all([
    ...put.map((a) => tx.store.put(a)),
    ...remove.map((id) => tx.store.delete(id)),
    tx.done,
  ])
}

/** 用给定列表替换全部记录，并标记已初始化（同一事务） */
export async function replaceActivities(list: Activity[]): Promise<void> {
  const tx = (await getDB()).transaction(['activities', 'meta'], 'readwrite')
  const store = tx.objectStore('activities')
  await Promise.all([
    store.clear(),
    ...list.map((a) => store.put(a)),
    tx.objectStore('meta').put(true, 'initialized'),
    tx.done,
  ])
}

/** 读取 meta 中的一项（如新建记录的草稿，见 utils/draft） */
export async function getMeta(key: string): Promise<unknown> {
  return (await getDB()).get('meta', key)
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await getDB()).put('meta', value, key)
}

export async function deleteMeta(key: string): Promise<void> {
  await (await getDB()).delete('meta', key)
}

/** 写入失败是否因为存储配额不足 */
export const isQuotaError = (err: unknown) =>
  err instanceof DOMException && err.name === 'QuotaExceededError'
