/**
 * 图片压缩：把用户选择的照片缩放并转成 JPEG dataURL。
 *
 * 记录保存在 localStorage（通常仅 5MB 配额），手机原图一张就有 3~8MB，
 * base64 后再膨胀 1/3，不压缩的话存两三张就会写入失败、数据丢失。
 * 缩到长边 1280px、质量 0.8 后单张通常在 100~300KB。
 */
const MAX_EDGE = 1280
const QUALITY = 0.8

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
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

export async function compressImage(file: File): Promise<string> {
  const img = await loadImage(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight))
  const width = Math.round(img.naturalWidth * scale)
  const height = Math.round(img.naturalHeight * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持图片处理')

  // JPEG 不支持透明，先铺白底，避免 PNG 透明区域变黑
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)
  return canvas.toDataURL('image/jpeg', QUALITY)
}
