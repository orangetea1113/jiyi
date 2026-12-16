import { isDemoActivity } from '../data/mockData'
import type { Activity, PhotoRecord } from '../types'
import { createId } from './id'

/**
 * 照片引用（Activity.photos 的元素）
 *
 * - 照片库 id：上传的照片以 Blob 存在 IndexedDB 的 photos 存储中，记录里只保存 id。
 *   这样加载记录时不会把所有照片读进内存，列表也能用缩略图。
 * - 可直接显示的 URL（data: / http: 等）：示例数据的内联 SVG。
 *
 * id 由 createId 生成（UUID），不含冒号；URL 都带协议冒号，以此区分。
 */
export const isStoredPhoto = (ref: string) => !ref.includes(':')

/** 记录中引用的照片库 id */
export const storedPhotoIds = (list: readonly Activity[]) =>
  list.flatMap((a) => a.photos.filter(isStoredPhoto))

/** dataURL → Blob；格式不对时返回 null */
export function dataUrlToBlob(url: string): Blob | null {
  const m = /^data:([^,]*?)(;base64)?,(.*)$/s.exec(url)
  if (!m) return null
  try {
    let bytes: Uint8Array<ArrayBuffer>
    if (m[2]) {
      const bin = atob(m[3])
      bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    } else {
      bytes = new TextEncoder().encode(decodeURIComponent(m[3]))
    }
    return new Blob([bytes], { type: m[1] || 'text/plain' })
  } catch {
    return null
  }
}

/** Blob → base64 dataURL（不依赖 FileReader，测试环境也可用） */
export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  // 分段拼接：一次展开过多参数会超出调用栈
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(bin)}`
}

/**
 * 把记录中内联的 dataURL 照片转存为照片库记录，记录改为引用新 id。
 * 用于旧数据迁移与导入备份；示例记录与无法解析的 dataURL 保持原样。
 */
export function externalizePhotos(
  list: readonly Activity[],
  now = Date.now(),
): { activities: Activity[]; photos: PhotoRecord[] } {
  const photos: PhotoRecord[] = []
  const activities = list.map((a) => {
    if (isDemoActivity(a) || !a.photos.some((p) => p.startsWith('data:'))) return a
    return {
      ...a,
      photos: a.photos.map((ref) => {
        const blob = ref.startsWith('data:') ? dataUrlToBlob(ref) : null
        if (!blob) return ref
        const id = createId()
        photos.push({ id, blob, thumb: null, createdAt: now })
        return id
      }),
    }
  })
  return { activities, photos }
}
