/**
 * 图片压缩：把用户选择的照片缩放并转成 JPEG Blob。
 *
 * 手机原图一张就有 3~8MB，照片存在 IndexedDB 中（见 store/photos），
 * 不压缩会迅速占满存储，也会拖慢读写与渲染。
 * 原图缩到长边 1280px、质量 0.8 后单张通常在 100~300KB；
 * 列表 / 照片墙用的缩略图短边 240px，单张约 10~20KB。
 */
const MAX_EDGE = 1280
const QUALITY = 0.8
const THUMB_SHORT_EDGE = 240
const THUMB_QUALITY = 0.75

function loadImage(source: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(source)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片解析失败'))
    }
    img.src = url
  })
}

/** 按 scale(宽, 高) 给出的比例缩放（不放大）并编码为 JPEG */
async function resizeToJpeg(
  source: Blob,
  scaleOf: (w: number, h: number) => number,
  quality: number,
): Promise<Blob> {
  const img = await loadImage(source)
  const scale = Math.min(1, scaleOf(img.naturalWidth, img.naturalHeight))
  const width = Math.max(1, Math.round(img.naturalWidth * scale))
  const height = Math.max(1, Math.round(img.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持图片处理')

  // JPEG 不支持透明，先铺白底，避免 PNG 透明区域变黑
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('图片处理失败'))),
      'image/jpeg',
      quality,
    ),
  )
}

/** 上传照片：长边缩到 1280px */
export const compressImage = (file: Blob) =>
  resizeToJpeg(file, (w, h) => MAX_EDGE / Math.max(w, h), QUALITY)

/** 缩略图：短边缩到 240px（列表与照片墙都按 cover 裁成方块显示，保证短边够清晰） */
export const makeThumbnail = (photo: Blob) =>
  resizeToJpeg(photo, (w, h) => THUMB_SHORT_EDGE / Math.min(w, h), THUMB_QUALITY)
