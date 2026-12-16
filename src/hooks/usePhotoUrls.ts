import { useEffect, useState } from 'react'
import { getPhotoUrl, peekPhotoUrl, type PhotoVariant } from '../store/photos'

const peekAll = (refs: readonly string[], variant: PhotoVariant) =>
  refs.map((ref) => peekPhotoUrl(ref, variant))

/**
 * 照片引用 → 可显示的 URL（与 refs 一一对应；尚未读出或照片不存在时为 undefined）。
 * 已缓存的照片首帧即可显示，其余异步读取后更新。
 */
export function usePhotoUrls(refs: readonly string[], variant: PhotoVariant): (string | undefined)[] {
  const key = `${variant}\n${refs.join('\n')}`
  const [loaded, setLoaded] = useState<{ key: string; urls: (string | undefined)[] } | null>(null)

  useEffect(() => {
    let cancelled = false
    void Promise.all(refs.map((ref) => getPhotoUrl(ref, variant))).then((urls) => {
      if (!cancelled) setLoaded({ key, urls })
    })
    return () => {
      cancelled = true
    }
    // refs / variant 的内容已编码在 key 中
  }, [key])

  return loaded?.key === key ? loaded.urls : peekAll(refs, variant)
}

/** 单张照片（如列表缩略图）；ref 为空时返回 undefined */
export function usePhotoUrl(ref: string | undefined, variant: PhotoVariant): string | undefined {
  return usePhotoUrls(ref ? [ref] : [], variant)[0]
}
