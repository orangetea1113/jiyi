/**
 * 分享图共用的 Canvas 2D 工具（年度回顾分享图 utils/reviewPoster、单条记录分享图 utils/recordPoster）。
 *
 * 分享图不截取页面 DOM（html2canvas 等对 emoji、系统字体、dataURL 图片的还原都不稳定），
 * 而是按固定版式重新绘制。
 */

export const FONT_FAMILY = `-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', system-ui, sans-serif`

export const font = (size: number, weight = 400) => `${weight} ${size}px ${FONT_FAMILY}`

/** 超出宽度时截断并加「…」（measure 返回文本绘制宽度） */
export function fitText(text: string, maxWidth: number, measure: (s: string) => number): string {
  if (measure(text) <= maxWidth) return text
  const chars = Array.from(text) // 按码点切，避免把 emoji 切成半个
  let lo = 0
  let hi = chars.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (measure(chars.slice(0, mid).join('') + '…') <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return chars.slice(0, lo).join('') + '…'
}

/** 不能出现在行首的标点 */
const NO_LINE_START = /^[，。、；：！？）》」』〕】”’,.;:!?)\]}…]$/

/**
 * 按宽度折行，最多 maxLines 行，放不下时最后一行截断加「…」。
 * 逐字折行（中文没有词间空格）；原文的换行保留，连续空行合并；行首的空格去掉；
 * 句末标点不放在行首（挂在上一行末尾，调用方给宽度留一个字的余量）。
 */
export function wrapText(text: string, maxWidth: number, maxLines: number, measure: (s: string) => number): string[] {
  const paragraphs = text
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
  const lines: string[] = []
  for (const p of paragraphs) {
    if (lines.length > maxLines) break
    let line = ''
    for (const ch of Array.from(p)) {
      // 句末标点不放在行首：挂在上一行末尾（略超出一点宽度）
      if (line && measure(line + ch) > maxWidth && !NO_LINE_START.test(ch)) {
        lines.push(line)
        line = ch === ' ' ? '' : ch
      } else {
        line += ch
      }
    }
    lines.push(line)
  }
  if (lines.length <= maxLines) return lines
  // 放不下：最后一行补「…」（加上后超宽时 fitText 会再截掉几个字）
  const kept = lines.slice(0, maxLines)
  kept[maxLines - 1] = fitText(kept[maxLines - 1] + '…', maxWidth, measure)
  return kept
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath()
  // roundRect 需要 Safari 16 / Firefox 112 及以上，更老的浏览器退化为直角
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  const img = new Image()
  img.src = src
  return img.decode().then(
    () => img,
    () => null, // 单张图片损坏不影响整张分享图
  )
}

/** 以 object-fit: cover 的方式把图片画进圆角矩形 */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const sw = w / scale
  const sh = h / scale
  const sx = (img.naturalWidth - sw) / 2
  const sy = (img.naturalHeight - sh) / 2
  ctx.save()
  roundRect(ctx, x, y, w, h, r)
  ctx.clip()
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
  ctx.restore()
}

/** 画布导出为 JPEG：带照片时比 PNG 小得多，社交软件也会再压缩一次 */
export function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片生成失败'))), 'image/jpeg', 0.92),
  )
}

/** Blob 转 dataURL（分享图预览用：微信等内置浏览器长按 blob: 图片无法保存，dataURL 可以） */
export function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('图片读取失败'))
    reader.readAsDataURL(blob)
  })
}

/**
 * 生成分享图：先带照片画；个别浏览器（老版 Safari）画过 SVG 图片后画布被标记为不可导出（SecurityError），
 * 这时去掉照片再画一次。
 */
export async function renderWithPhotoFallback(render: (withPhotos: boolean) => Promise<Blob>): Promise<Blob> {
  try {
    return await render(true)
  } catch (err) {
    if (err instanceof DOMException && err.name === 'SecurityError') return render(false)
    throw err
  }
}
