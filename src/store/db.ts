import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Activity, PhotoRecord } from '../types'
import { dataUrlToBlob } from '../utils/photoRef'
import { isDemoActivity } from '../data/mockData'
import { createId } from '../utils/id'

/**
 * IndexedDB 持久化层
 *
 * 为什么不用 localStorage：配额通常仅 5MB，照片存二三十张就满；
 * 且每次修改都要把整个 store 序列化重写。这里每条记录单独存一行（keyPath = id），
 * 增删改只写涉及的记录，容量取决于磁盘空间（通常数百 MB 以上）。
 * 照片以 Blob 单独存在 photos 中，记录只保存照片 id（见 utils/photoRef）。
 *
 * 升级数据结构：提高 DB_VERSION，在 upgrade 中按 oldVersion 逐级迁移，
 * 不要用 Mock 覆盖用户数据。
 *
 * 版本历史：
 *   1  activities、meta
 *   2  新增 photos：记录中内联的 dataURL 照片迁移为 Blob，记录改存照片 id
 */
const DB_NAME = 'ji-yi'
const DB_VERSION = 2

interface JiYiDB extends DBSchema {
  activities: { key: string; value: Activity }
  /**
   * 元信息，如 initialized：是否已完成首次初始化（写入 Mock 或迁移旧数据）；
   * draft:new：新建记录的未保存草稿
   */
  meta: { key: string; value: unknown }
  photos: { key: string; value: PhotoRecord; indexes: { createdAt: number } }
}

let dbPromise: Promise<IDBPDatabase<JiYiDB>> | null = null

function getDB(): Promise<IDBPDatabase<JiYiDB>> {
  dbPromise ??= openDB<JiYiDB>(DB_NAME, DB_VERSION, {
    async upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore('activities', { keyPath: 'id' })
        db.createObjectStore('meta')
      }
      if (oldVersion < 2) {
        const photos = db.createObjectStore('photos', { keyPath: 'id' })
        photos.createIndex('createdAt', 'createdAt')
        // 只能等待本事务内的请求（等别的 Promise 会让升级事务提前提交），
        // 所以这里同步解码 dataURL，缩略图留到首次显示时生成
        const now = Date.now()
        const writes: Promise<unknown>[] = []
        let cursor = await tx.objectStore('activities').openCursor()
        while (cursor) {
          const a = cursor.value
          if (!isDemoActivity(a) && a.photos.some((p) => p.startsWith('data:'))) {
            const refs = a.photos.map((ref) => {
              const blob = ref.startsWith('data:') ? dataUrlToBlob(ref) : null
              if (!blob) return ref
              const id = createId()
              writes.push(photos.put({ id, blob, thumb: null, createdAt: now }))
              return id
            })
            writes.push(cursor.update({ ...a, photos: refs }))
          }
          cursor = await cursor.continue()
        }
        await Promise.all(writes)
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
  return (await getDB()).getAll('activities').then((list) => list.map(withDefaults))
}

/** 补齐后来新增的字段（旧记录里没有，不必为此升级数据库）：cost、companions、tags、details */
export const withDefaults = (a: Activity): Activity =>
  a.cost === undefined || a.companions === undefined || a.tags === undefined || a.details === undefined
    ? { ...a, cost: a.cost ?? null, companions: a.companions ?? [], tags: a.tags ?? [], details: a.details ?? {} }
    : a

/** 一次写入涉及的记录与照片 */
export interface Changes {
  put?: readonly Activity[]
  remove?: readonly string[]
  putPhotos?: readonly PhotoRecord[]
  removePhotos?: readonly string[]
}

/** 在一个事务中写入 / 删除若干记录与照片（全部成功或全部失败） */
export async function saveActivities({
  put = [],
  remove = [],
  putPhotos = [],
  removePhotos = [],
}: Changes): Promise<void> {
  const tx = (await getDB()).transaction(['activities', 'photos'], 'readwrite')
  const activities = tx.objectStore('activities')
  const photos = tx.objectStore('photos')
  // 单项请求的 Promise 也要一起等待，否则事务中止时会产生未处理的 rejection
  await Promise.all([
    ...put.map((a) => activities.put(a)),
    ...remove.map((id) => activities.delete(id)),
    ...putPhotos.map((p) => photos.put(p)),
    ...removePhotos.map((id) => photos.delete(id)),
    tx.done,
  ])
}

/**
 * 用给定列表替换全部记录，并标记已初始化（同一事务）。
 * 照片不整体清空（草稿可能还引用着），由调用方指明要增删的照片。
 */
export async function replaceActivities(
  list: readonly Activity[],
  { putPhotos = [], removePhotos = [] }: Pick<Changes, 'putPhotos' | 'removePhotos'> = {},
): Promise<void> {
  const tx = (await getDB()).transaction(['activities', 'meta', 'photos'], 'readwrite')
  const store = tx.objectStore('activities')
  const photos = tx.objectStore('photos')
  await Promise.all([
    store.clear(),
    ...list.map((a) => store.put(a)),
    ...putPhotos.map((p) => photos.put(p)),
    ...removePhotos.map((id) => photos.delete(id)),
    tx.objectStore('meta').put(true, 'initialized'),
    tx.done,
  ])
}

export async function getPhoto(id: string): Promise<PhotoRecord | undefined> {
  return (await getDB()).get('photos', id)
}

/** 新上传的照片先单独写入（表单保存前草稿就要引用它），未被引用的由 removeOrphanPhotos 清理 */
export async function putPhoto(photo: PhotoRecord): Promise<void> {
  await (await getDB()).put('photos', photo)
}

/** 回写懒生成的缩略图；照片已被删除时忽略 */
export async function setPhotoThumb(id: string, thumb: Blob): Promise<void> {
  const tx = (await getDB()).transaction('photos', 'readwrite')
  const photo = await tx.store.get(id)
  if (photo) await tx.store.put({ ...photo, thumb })
  await tx.done
}

/**
 * 删除创建早于 before、且不在 keep 中的照片，返回删除的 id。
 * 只看 createdAt 索引的键，不读出照片内容。
 */
export async function removeOrphanPhotos(keep: ReadonlySet<string>, before: number): Promise<string[]> {
  const tx = (await getDB()).transaction('photos', 'readwrite')
  const ids = await tx.store.index('createdAt').getAllKeys(IDBKeyRange.upperBound(before, true))
  const orphans = ids.filter((id) => !keep.has(id))
  await Promise.all([...orphans.map((id) => tx.store.delete(id)), tx.done])
  return orphans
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
