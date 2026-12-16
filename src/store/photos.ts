import type { Activity } from '../types'
import { compressImage, makeThumbnail } from '../utils/image'
import { createId } from '../utils/id'
import { blobToDataUrl, isStoredPhoto, storedPhotoIds } from '../utils/photoRef'
import { getPhoto, putPhoto, removeOrphanPhotos, setPhotoThumb } from './db'

/**
 * 照片库的运行时访问：按需读取 Blob 并生成 object URL（带缓存）、上传、导出时内联。
 * 照片引用的规则见 utils/photoRef。
 */
export type PhotoVariant = 'thumb' | 'full'

/** `${variant}:${id}` → object URL。照片删除时释放，其余在页面生命周期内复用 */
const urls = new Map<string, string>()
const loading = new Map<string, Promise<string | undefined>>()
const cacheKey = (id: string, variant: PhotoVariant) => `${variant}:${id}`

async function loadUrl(id: string, variant: PhotoVariant): Promise<string | undefined> {
  const photo = await getPhoto(id)
  if (!photo) return undefined
  if (variant === 'full') return URL.createObjectURL(photo.blob)
  let thumb = photo.thumb
  if (!thumb) {
    // 旧数据迁移 / 导入的照片没有缩略图：首次显示时生成并回写
    try {
      thumb = await makeThumbnail(photo.blob)
      void setPhotoThumb(id, thumb).catch((err: unknown) => console.warn('[photos] 缩略图回写失败', err))
    } catch {
      return URL.createObjectURL(photo.blob) // 生成失败时退回原图
    }
  }
  return URL.createObjectURL(thumb)
}

/** 同步读取已缓存的 URL（内联 URL 原样返回），用于首帧渲染避免闪烁 */
export function peekPhotoUrl(ref: string, variant: PhotoVariant): string | undefined {
  return isStoredPhoto(ref) ? urls.get(cacheKey(ref, variant)) : ref
}

/** 照片的可显示 URL；照片不存在或读取失败时为 undefined */
export function getPhotoUrl(ref: string, variant: PhotoVariant): Promise<string | undefined> {
  if (!isStoredPhoto(ref)) return Promise.resolve(ref)
  const key = cacheKey(ref, variant)
  const cached = urls.get(key)
  if (cached) return Promise.resolve(cached)
  let task = loading.get(key)
  if (!task) {
    task = loadUrl(ref, variant)
      .then((url) => {
        if (url) urls.set(key, url)
        return url
      })
      .catch((err: unknown) => {
        console.warn('[photos] 读取照片失败', err)
        return undefined
      })
      .finally(() => loading.delete(key))
    loading.set(key, task)
  }
  return task
}

/** 照片已删除：释放对应的 object URL */
export function forgetPhotos(ids: readonly string[]) {
  for (const id of ids) {
    for (const variant of ['thumb', 'full'] as const) {
      const key = cacheKey(id, variant)
      const url = urls.get(key)
      if (url) URL.revokeObjectURL(url)
      urls.delete(key)
    }
  }
}

/**
 * 压缩并保存一张新照片，返回照片 id 与可显示的 URL。
 * 保存后、记录保存前就写入照片库：草稿需要引用它；最终没被引用的由 cleanupOrphanPhotos 清理。
 */
export async function addPhoto(file: Blob): Promise<{ id: string; url: string }> {
  const blob = await compressImage(file)
  const thumb = await makeThumbnail(blob).catch(() => null)
  const id = createId()
  await putPhoto({ id, blob, thumb, createdAt: Date.now() })
  const url = URL.createObjectURL(blob)
  urls.set(cacheKey(id, 'full'), url)
  if (thumb) urls.set(cacheKey(id, 'thumb'), URL.createObjectURL(thumb))
  return { id, url }
}

/** 导出备份：把照片库引用换成内联 dataURL，备份文件自成一体，格式与旧版一致 */
export function inlinePhotos(list: readonly Activity[]): Promise<Activity[]> {
  return Promise.all(
    list.map(async (a) => {
      if (!a.photos.some(isStoredPhoto)) return a
      const refs = await Promise.all(
        a.photos.map(async (ref) => {
          if (!isStoredPhoto(ref)) return ref
          const photo = await getPhoto(ref)
          return photo ? blobToDataUrl(photo.blob) : null
        }),
      )
      return { ...a, photos: refs.filter((r): r is string => r !== null) }
    }),
  )
}

/** 新上传的照片留出的宽限期：期间其它标签页的表单可能还没保存或写草稿 */
const ORPHAN_GRACE_MS = 24 * 3600_000

/**
 * 清理没有被任何记录或草稿引用的照片（上传后放弃保存、编辑时移除的照片等）。
 * 返回删除的 id。
 */
export async function cleanupOrphanPhotos(
  activities: readonly Activity[],
  draftPhotos: readonly string[] = [],
  now = Date.now(),
): Promise<string[]> {
  const keep = new Set([...storedPhotoIds(activities), ...draftPhotos.filter(isStoredPhoto)])
  const removed = await removeOrphanPhotos(keep, now - ORPHAN_GRACE_MS)
  forgetPhotos(removed)
  return removed
}
