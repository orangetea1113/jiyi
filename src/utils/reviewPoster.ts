import { PRIMARY_COLOR } from '../constants/activityTypes'
import type { YearReview } from './yearReview'
import { canvasToJpeg, drawCover, fitText, font, loadImage, roundRect } from './canvas'

/**
 * 年度回顾分享图（Canvas 2D 直接绘制，宽 1080px，高度随内容变化）
 *
 * posterContent 决定画什么（纯函数，可测试），renderPoster 负责画。共用的绘制工具见 utils/canvas。
 */

export interface PosterContent {
  year: number
  total: number
  kpis: { label: string; value: number }[]
  monthly: number[]
  busiestMonths: number[]
  /** 月度图右上角的说明，如「最忙 8月 · 10 场」 */
  monthlyCaption: string
  /** 场数最多的前 3 个类型 */
  topTypes: { icon: string; label: string; count: number }[]
  /** 年度之最，最多 3 行 */
  highlights: { icon: string; label: string; text: string }[]
  /** 照片（最多 3 张）：posterContent 给出照片引用，ReviewPage 绘制前替换为可显示的 URL */
  photos: string[]
}

export function posterContent(r: YearReview): PosterContent {
  const highlights: PosterContent['highlights'] = []
  if (r.topPlace) highlights.push({ icon: '📍', label: '最常去', text: `${r.topPlace.name}（${r.topPlace.count} 次）` })
  if (r.topRated[0]) highlights.push({ icon: '⭐', label: '评分最高', text: r.topRated[0].title })
  if (r.newProvinces.length > 0) {
    highlights.push({ icon: '🗺️', label: '新点亮', text: `${r.newProvinces.length} 个省份` })
  }
  if (highlights.length < 3 && r.total > 0) {
    highlights.push({ icon: '📆', label: '周末出门', text: `${Math.round(r.weekendShare * 100)}% 的活动在周末` })
  }

  return {
    year: r.year,
    total: r.total,
    kpis: [
      { label: '城市', value: r.cities },
      { label: '省份', value: r.provinces },
      { label: '地点', value: r.places },
    ],
    monthly: r.monthly,
    busiestMonths: r.busiestMonths,
    monthlyCaption: r.busiestMonths.length
      ? `最忙 ${r.busiestMonths.map((m) => `${m + 1}月`).join('、')} · ${r.busiestCount} 场`
      : '',
    topTypes: r.types.slice(0, 3).map((t) => ({ icon: t.icon, label: t.label, count: t.count })),
    highlights: highlights.slice(0, 3),
    photos: r.photos.slice(0, 3).map((p) => p.src),
  }
}

// ---------------- 绘制 ----------------

const W = 1080
const PAD = 48
const CARD_PAD = 44
const TEXT = '#323233'
const TEXT_2 = '#969799'
const BG = '#f7f8fa'
const MUTED_BAR = '#c8c9cc'
const BORDER = '#ebedf0'

const HEADER_H = 520
const MONTHLY_H = 440
const TYPE_ROW_H = 68
/** 卡片标题区高度（标题到第一行内容） */
const CARD_TITLE_H = 72
const HIGHLIGHT_ROW_H = 76
const PHOTO_GAP = 20
const FOOTER_H = 150

/** 第二张卡片（类型 + 年度之最）的高度 */
const summaryHeight = (c: PosterContent) =>
  CARD_PAD + CARD_TITLE_H + c.topTypes.length * TYPE_ROW_H + (c.highlights.length ? 32 + c.highlights.length * HIGHLIGHT_ROW_H : 0) + CARD_PAD - 16

const photoSize = () => (W - PAD * 2 - PHOTO_GAP * 2) / 3

/** 整张图的高度 */
export function posterHeight(c: PosterContent): number {
  return HEADER_H + 40 + MONTHLY_H + 32 + summaryHeight(c) + (c.photos.length ? 32 + photoSize() : 0) + FOOTER_H
}

export async function renderPoster(c: PosterContent): Promise<Blob> {
  // 等系统字体就绪，避免首帧用回退字体排版
  await document.fonts?.ready
  const photos = await Promise.all(c.photos.map(loadImage))

  const H = posterHeight(c)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持生成图片')
  const fit = (text: string, maxWidth: number) => fitText(text, maxWidth, (s) => ctx.measureText(s).width)

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, W, H)

  // ---- 头部：品牌红渐变 + 总数 ----
  const grad = ctx.createLinearGradient(0, 0, W, HEADER_H)
  grad.addColorStop(0, PRIMARY_COLOR)
  grad.addColorStop(1, '#ff6b5e')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, HEADER_H)

  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'
  ctx.font = font(40, 600)
  ctx.fillText(`迹忆 · ${c.year} 年度回顾`, PAD, 112)

  ctx.font = font(200, 700)
  const totalText = String(c.total)
  ctx.fillText(totalText, PAD - 8, 340)
  const totalW = ctx.measureText(totalText).width
  ctx.font = font(52, 500)
  ctx.fillText('场线下活动', PAD + totalW + 8, 330)

  ctx.globalAlpha = 0.9
  ctx.font = font(36)
  ctx.fillText(fit(`走过 ${c.kpis.map((k) => `${k.value} 个${k.label}`).join(' · ')}`, W - PAD * 2), PAD, 432)
  ctx.globalAlpha = 1

  // ---- 每月场次 ----
  let y = HEADER_H + 40
  const cardW = W - PAD * 2
  ctx.fillStyle = '#fff'
  roundRect(ctx, PAD, y, cardW, MONTHLY_H, 32)
  ctx.fill()

  ctx.fillStyle = TEXT
  ctx.font = font(40, 600)
  ctx.fillText('每月场次', PAD + CARD_PAD, y + 84)
  if (c.monthlyCaption) {
    ctx.fillStyle = TEXT_2
    ctx.font = font(30)
    ctx.textAlign = 'right'
    ctx.fillText(c.monthlyCaption, W - PAD - CARD_PAD, y + 82)
    ctx.textAlign = 'left'
  }

  const plotX = PAD + CARD_PAD
  const plotW = cardW - CARD_PAD * 2
  const plotTop = y + 150
  const plotBottom = y + 350
  const slot = plotW / 12
  const barW = Math.min(48, slot * 0.6)
  const max = Math.max(1, ...c.monthly)
  c.monthly.forEach((v, i) => {
    const cx = plotX + slot * i + slot / 2
    const isMax = c.busiestMonths.includes(i)
    if (v > 0) {
      const h = Math.max(6, ((plotBottom - plotTop) * v) / max)
      ctx.fillStyle = isMax ? PRIMARY_COLOR : MUTED_BAR
      roundRect(ctx, cx - barW / 2, plotBottom - h, barW, h, [10, 10, 0, 0])
      ctx.fill()
      if (isMax) {
        ctx.fillStyle = TEXT
        ctx.font = font(30, 600)
        ctx.textAlign = 'center'
        ctx.fillText(String(v), cx, plotBottom - h - 14)
      }
    }
    ctx.fillStyle = TEXT_2
    ctx.font = font(26)
    ctx.textAlign = 'center'
    ctx.fillText(String(i + 1), cx, plotBottom + 46)
    ctx.textAlign = 'left'
  })
  ctx.fillStyle = BORDER
  ctx.fillRect(plotX, plotBottom, plotW, 2)

  // ---- 类型 + 年度之最 ----
  y += MONTHLY_H + 32
  const sumH = summaryHeight(c)
  ctx.fillStyle = '#fff'
  roundRect(ctx, PAD, y, cardW, sumH, 32)
  ctx.fill()

  ctx.fillStyle = TEXT
  ctx.font = font(40, 600)
  ctx.fillText('最常参加', PAD + CARD_PAD, y + 84)

  let rowY = y + CARD_PAD + CARD_TITLE_H
  const labelW = 200
  const countW = 110
  const barX = PAD + CARD_PAD + labelW
  const barMaxW = cardW - CARD_PAD * 2 - labelW - countW
  const maxType = Math.max(1, ...c.topTypes.map((t) => t.count))
  for (const t of c.topTypes) {
    const mid = rowY + TYPE_ROW_H / 2
    ctx.fillStyle = TEXT
    ctx.font = font(34)
    ctx.textBaseline = 'middle'
    ctx.fillText(`${t.icon} ${t.label}`, PAD + CARD_PAD, mid)
    ctx.fillStyle = PRIMARY_COLOR
    roundRect(ctx, barX, mid - 10, Math.max(8, (barMaxW * t.count) / maxType), 20, [0, 10, 10, 0])
    ctx.fill()
    ctx.fillStyle = TEXT
    ctx.textAlign = 'right'
    ctx.fillText(`${t.count} 场`, W - PAD - CARD_PAD, mid)
    ctx.textAlign = 'left'
    rowY += TYPE_ROW_H
  }

  if (c.highlights.length) {
    rowY += 16
    ctx.fillStyle = BORDER
    ctx.fillRect(PAD + CARD_PAD, rowY, cardW - CARD_PAD * 2, 2)
    rowY += 16
    for (const h of c.highlights) {
      const mid = rowY + HIGHLIGHT_ROW_H / 2
      ctx.font = font(32)
      ctx.fillStyle = TEXT_2
      ctx.fillText(`${h.icon} ${h.label}`, PAD + CARD_PAD, mid)
      ctx.fillStyle = TEXT
      ctx.font = font(34, 500)
      const textX = PAD + CARD_PAD + 230
      ctx.fillText(fit(h.text, W - PAD - CARD_PAD - textX), textX, mid)
      rowY += HIGHLIGHT_ROW_H
    }
  }
  ctx.textBaseline = 'alphabetic'

  // ---- 照片 ----
  y += sumH
  if (c.photos.length) {
    y += 32
    const size = photoSize()
    photos.forEach((img, i) => {
      const x = PAD + i * (size + PHOTO_GAP)
      if (img) {
        drawCover(ctx, img, x, y, size, size, 24)
      } else {
        ctx.fillStyle = BORDER
        roundRect(ctx, x, y, size, size, 24)
        ctx.fill()
      }
    })
    y += size
  }

  // ---- 页脚 ----
  ctx.textAlign = 'center'
  ctx.fillStyle = TEXT_2
  ctx.font = font(30)
  ctx.fillText('迹忆 · 记录每一次线下奇遇', W / 2, y + FOOTER_H / 2 + 16)
  ctx.textAlign = 'left'

  return canvasToJpeg(canvas)
}
