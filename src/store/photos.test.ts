import { describe, expect, it, vi } from 'vitest'
import { openDB } from 'idb'
import { makeActivity } from '../test/factories'
import type { Activity, PhotoRecord } from '../types'

const JPEG = 'data:image/jpeg;base64,AQID' // 字节 1 2 3
const bytes = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())]

/** 加载全新的 db / photos 模块（模拟重新打开应用） */
async function load() {
  vi.resetModules()
  return { db: await import('./db'), photos: await import('./photos') }
}

const photo = (id: string, createdAt = 0): PhotoRecord => ({
  id,
  blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }),
  thumb: null,
  createdAt,
})

/** 按第 1 版结构建库（照片以 dataURL 内联在记录中） */
async function seedV1(activities: Activity[]) {
  const v1 = await openDB('ji-yi', 1, {
    upgrade(db) {
      db.createObjectStore('activities', { keyPath: 'id' })
      db.createObjectStore('meta')
    },
  })
  for (const a of activities) await v1.put('activities', a)
  await v1.put('meta', true, 'initialized')
  v1.close()
}

describe('数据库升级到 v2', () => {
  it('记录中的 dataURL 照片迁移到照片库，记录改存 id；示例记录不动', async () => {
    const user = makeActivity({ id: 'u1', photos: [JPEG, JPEG] })
    const noPhoto = makeActivity({ id: 'u2', photos: [] })
    const demo = makeActivity({ id: 'mock-1', photos: ['data:image/svg+xml,%3Csvg%2F%3E'] })
    await seedV1([user, noPhoto, demo])

    const { db } = await load()
    expect(await db.isInitialized()).toBe(true)
    const byId = new Map((await db.loadActivities()).map((a) => [a.id, a]))

    const migrated = byId.get('u1')!
    expect(migrated).toEqual({ ...user, photos: migrated.photos })
    expect(migrated.photos).toHaveLength(2)
    expect(new Set(migrated.photos).size).toBe(2)
    for (const id of migrated.photos) {
      const stored = (await db.getPhoto(id))!
      expect(stored.thumb).toBeNull()
      expect(stored.blob.type).toBe('image/jpeg')
      expect(await bytes(stored.blob)).toEqual([1, 2, 3])
    }
    expect(byId.get('u2')).toEqual(noPhoto)
    expect(byId.get('mock-1')).toEqual(demo)
  })
})

describe('照片 URL', () => {
  it('内联 URL 原样返回；照片库中的照片生成 object URL 并缓存；不存在时为 undefined', async () => {
    const { db, photos } = await load()
    await db.putPhoto(photo('p1'))

    expect(await photos.getPhotoUrl(JPEG, 'thumb')).toBe(JPEG)
    expect(photos.peekPhotoUrl('p1', 'full')).toBeUndefined()

    const url = await photos.getPhotoUrl('p1', 'full')
    expect(url).toMatch(/^blob:/)
    expect(photos.peekPhotoUrl('p1', 'full')).toBe(url)
    expect(await photos.getPhotoUrl('p1', 'full')).toBe(url)
    // 测试环境无法生成缩略图：退回原图
    expect(await photos.getPhotoUrl('p1', 'thumb')).toMatch(/^blob:/)

    expect(await photos.getPhotoUrl('missing', 'full')).toBeUndefined()

    photos.forgetPhotos(['p1'])
    expect(photos.peekPhotoUrl('p1', 'full')).toBeUndefined()
  })
})

describe('导出内联照片', () => {
  it('照片库引用换成 dataURL，缺失的照片跳过，内联 URL 保留', async () => {
    const { db, photos } = await load()
    await db.putPhoto(photo('p1'))
    const withPhotos = makeActivity({ photos: ['p1', 'missing', JPEG] })
    const without = makeActivity({ photos: [] })

    const [a, b] = await photos.inlinePhotos([withPhotos, without])
    expect(a.photos).toEqual([JPEG, JPEG])
    expect(withPhotos.photos).toEqual(['p1', 'missing', JPEG]) // 不修改原记录
    expect(b).toBe(without)
  })
})

describe('清理未引用的照片', () => {
  it('只删除超过宽限期、且不被记录或草稿引用的照片', async () => {
    const { db, photos } = await load()
    const now = 10 * 24 * 3600_000
    const old = now - 2 * 24 * 3600_000
    await Promise.all([
      db.putPhoto(photo('used', old)),
      db.putPhoto(photo('draft', old)),
      db.putPhoto(photo('orphan', old)),
      db.putPhoto(photo('fresh', now - 60_000)), // 刚上传、表单还没保存
    ])

    const removed = await photos.cleanupOrphanPhotos([makeActivity({ photos: ['used', JPEG] })], ['draft'], now)

    expect(removed).toEqual(['orphan'])
    expect(await db.getPhoto('orphan')).toBeUndefined()
    for (const id of ['used', 'draft', 'fresh']) expect(await db.getPhoto(id)).toBeDefined()
  })
})
