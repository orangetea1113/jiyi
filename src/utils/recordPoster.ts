import type { Activity } from '../types'
import { getTypeConfig, PRIMARY_COLOR, resolveType, typeBg } from '../constants/activityTypes'
import { typeInks } from './contrast'
import { posterDetailLines } from './details'
import { canvasToJpeg, drawCover, fitText, font, loadImage, roundRect, wrapText } from './canvas'

/**
 * 单条记录分享图：票根样式（Canvas 2D 绘制，宽 1080px，高度随内容变化）。
 *
 * 版式：类型色渐变底 + 白色票面；票面上方是第一张照片（没有照片时是类型图标），
 * 中间是标题、时间、地点、类型专属字段（卡司、座位、密室结果、剧本杀角色等）、同行人、评分与感受，撕口虚线下方的存根写着编号。
 * 不画花费。感受、同行人由用户在预览里决定是否显示。
 *
 * recordPosterContent 决定画什么（纯函数，可测试），renderRecordPoster 负责画。
 */

export interface RecordPosterOptions {
  /** 显示「我的感受」 */
  note: boolean
  /** 显示同行人 */
  companions: boolean
}

export interface RecordPosterContent {
  title: string
  type: { icon: string; label: string; color: string }
  /** 「2026年8月18日 周二 19:30」 */
  date: string
  place: string
  /** 类型专属字段，每项一行（已带图标），见 utils/details */
  details: string[]
  /** 「和 小林、小王」，不显示时为空 */
  companions: string
  /** 0 表示未评分 */
  rating: number
  /** 不显示时为空 */
  note: string
  /** 第几条记录（全部记录按时间先后） */
  number: number
  /** 「第 3 次展览」；类型为「其他」时为空 */
  typeOrdinal: string
  /** 第一张照片的引用；绘制前替换为可显示的 URL */
  photo: string | null
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const pad2 = (n: number) => String(n).padStart(2, '0')

export function formatPosterDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 周${WEEKDAYS[d.getDay()]} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** 时间先后；同一时间按创建先后、再按 id，保证编号稳定 */
const byTime = (a: Activity, b: Activity) =>
  a.startTime - b.startTime || a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

export function recordPosterContent(
  activity: Activity,
  all: readonly Activity[],
  options: RecordPosterOptions,
): RecordPosterContent {
  const typeCfg = getTypeConfig(activity.type)
  const type = resolveType(activity.type)
  let number = 0
  let typeCount = 0
  for (const a of all) {
    if (byTime(a, activity) > 0) continue
    number += 1
    if (resolveType(a.type) === type) typeCount += 1
  }

  return {
    title: activity.title,
    type: { icon: typeCfg.icon, label: typeCfg.label, color: typeCfg.color },
    date: formatPosterDate(activity.startTime),
    place: activity.locationName || activity.city || '',
    details: posterDetailLines(activity),
    companions: options.companions && activity.companions.length ? `和 ${activity.companions.join('、')}` : '',
    rating: activity.rating,
    note: options.note ? activity.note.trim() : '',
    number,
    typeOrdinal: type === 'other' ? '' : `第 ${typeCount} 次${typeCfg.label}`,
    photo: activity.photos[0] ?? null,
  }
}

// ---------------- 绘制 ----------------

const W = 1080
const MARGIN = 64
const CARD_X = MARGIN
const CARD_W = W - MARGIN * 2
const PAD = 56
const TEXT_W = CARD_W - PAD * 2
const TEXT = '#323233'
const TEXT_2 = '#646566'
const TEXT_3 = '#969799'
const STAR_OFF = '#dcdee0'
const DASH = '#dcdee0'

const PHOTO_H = Math.round((CARD_W * 3) / 4)
const ICON_H = 340
const CHIP_H = 60
const TITLE_SIZE = 60
const TITLE_LH = 80
const TITLE_MAX_LINES = 3
const META_LH = 62
const NOTE_LH = 54
const NOTE_MAX_LINES = 5
const NOTCH_R = 26
const STUB_H = 196

/** 五角星 */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.45
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    ctx.lineTo(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle))
  }
  ctx.closePath()
}

export async function renderRecordPoster(c: RecordPosterContent): Promise<Blob> {
  // 等系统字体就绪，避免首帧用回退字体排版
  await document.fonts?.ready
  const photo = c.photo ? await loadImage(c.photo) : null

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持生成图片')
  const measureWith = (f: string) => (s: string) => {
    ctx.font = f
    return ctx.measureText(s).width
  }

  // ---- 先排版，算出高度（改画布尺寸会重置画笔状态，所以排版在前） ----
  // 折行宽度留出一个字：行尾可能挂一个标点（见 wrapText）
  const titleLines = wrapText(c.title, TEXT_W - TITLE_SIZE, TITLE_MAX_LINES, measureWith(font(TITLE_SIZE, 600)))
  const metaMeasure = measureWith(font(34))
  const meta = [
    `📅  ${c.date}`,
    c.place && `📍  ${c.place}`,
    ...c.details,
    c.companions && `👥  ${c.companions}`,
  ]
    .filter(Boolean)
    .map((s) => fitText(s, TEXT_W, metaMeasure))
  const noteLines = c.note ? wrapText(`“${c.note}”`, TEXT_W - 34, NOTE_MAX_LINES, measureWith(font(34))) : []

  const topH = photo ? PHOTO_H : ICON_H
  const bodyH =
    PAD +
    CHIP_H +
    32 +
    titleLines.length * TITLE_LH +
    16 +
    meta.length * META_LH +
    (c.rating > 0 ? META_LH : 0) +
    (noteLines.length ? 28 + noteLines.length * NOTE_LH : 0) +
    PAD
  const cardY = MARGIN + 24
  const perfY = cardY + topH + bodyH
  const cardH = topH + bodyH + STUB_H
  const H = cardY + cardH + 120

  canvas.width = W
  canvas.height = H

  // ---- 背景：类型色渐变 ----
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, c.type.color)
  bg.addColorStop(1, `${c.type.color}99`)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // ---- 票面 ----
  ctx.fillStyle = '#fff'
  roundRect(ctx, CARD_X, cardY, CARD_W, cardH, 36)
  ctx.fill()

  // 顶部：照片或类型图标
  if (photo) {
    drawCover(ctx, photo, CARD_X, cardY, CARD_W, PHOTO_H, [36, 36, 0, 0])
  } else {
    ctx.fillStyle = typeBg(c.type.color)
    roundRect(ctx, CARD_X, cardY, CARD_W, ICON_H, [36, 36, 0, 0])
    ctx.fill()
    ctx.font = font(150)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = TEXT
    ctx.fillText(c.type.icon, W / 2, cardY + ICON_H / 2 + 6)
    ctx.textAlign = 'left'
  }

  let y = cardY + topH + PAD
  const x = CARD_X + PAD

  // 类型标签
  const chipBg = typeBg(c.type.color)
  const chipText = `${c.type.icon} ${c.type.label}`
  ctx.font = font(30, 500)
  const chipW = ctx.measureText(chipText).width + 48
  ctx.fillStyle = '#fff'
  roundRect(ctx, x, y, chipW, CHIP_H, CHIP_H / 2)
  ctx.fill()
  ctx.fillStyle = chipBg
  ctx.fill()
  ctx.fillStyle = typeInks(c.type.color, chipBg).light
  ctx.textBaseline = 'middle'
  ctx.fillText(chipText, x + 24, y + CHIP_H / 2 + 1)
  y += CHIP_H + 32

  // 标题
  ctx.fillStyle = TEXT
  ctx.font = font(TITLE_SIZE, 600)
  for (const line of titleLines) {
    ctx.fillText(line, x, y + TITLE_LH / 2)
    y += TITLE_LH
  }
  y += 16

  // 时间、地点、同行人
  ctx.fillStyle = TEXT_2
  ctx.font = font(34)
  for (const line of meta) {
    ctx.fillText(line, x, y + META_LH / 2)
    y += META_LH
  }

  // 评分
  if (c.rating > 0) {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < c.rating ? PRIMARY_COLOR : STAR_OFF
      star(ctx, x + 20 + i * 52, y + META_LH / 2, 21)
      ctx.fill()
    }
    y += META_LH
  }

  // 感受
  if (noteLines.length) {
    y += 28
    ctx.fillStyle = TEXT_2
    ctx.font = font(34)
    for (const line of noteLines) {
      ctx.fillText(line, x, y + NOTE_LH / 2)
      y += NOTE_LH
    }
  }

  // ---- 撕口：两侧半圆缺口（用背景渐变填充，看起来是挖空的）+ 虚线 ----
  ctx.fillStyle = bg
  for (const cx of [CARD_X, CARD_X + CARD_W]) {
    ctx.beginPath()
    ctx.arc(cx, perfY, NOTCH_R, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = DASH
  ctx.lineWidth = 3
  ctx.setLineDash([14, 12])
  ctx.beginPath()
  ctx.moveTo(CARD_X + NOTCH_R + 16, perfY)
  ctx.lineTo(CARD_X + CARD_W - NOTCH_R - 16, perfY)
  ctx.stroke()
  ctx.setLineDash([])

  // ---- 存根：品牌 + 编号 ----
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = TEXT
  ctx.font = font(40, 600)
  ctx.fillText('迹忆', x, perfY + 92)
  ctx.fillStyle = TEXT_3
  ctx.font = font(28)
  ctx.fillText('记录每一次线下奇遇', x, perfY + 142)

  const right = CARD_X + CARD_W - PAD
  ctx.textAlign = 'right'
  ctx.fillStyle = PRIMARY_COLOR
  ctx.font = font(52, 700)
  ctx.fillText(`No.${String(c.number).padStart(4, '0')}`, right, perfY + 96)
  if (c.typeOrdinal) {
    ctx.fillStyle = TEXT_3
    ctx.font = font(28)
    ctx.fillText(c.typeOrdinal, right, perfY + 142)
  }
  ctx.textAlign = 'left'

  return canvasToJpeg(canvas)
}
