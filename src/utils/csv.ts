import { getTypeConfig } from '../constants/activityTypes'
import type { Activity } from '../types'
import { formatDateForFile } from './date'
import { DETAIL_CSV_HEADER, detailCsvCells } from './details'

/**
 * 导出表格（CSV）：给 Excel / WPS / Numbers 查看和统计用，不能用来恢复数据（恢复请用 JSON 备份）。
 *
 * - UTF-8 带 BOM、CRLF 换行：Excel 双击打开时中文不乱码
 * - 字段含逗号、引号、换行时加引号，引号写成两个
 * - 以 = + - @ 等开头的文本前加 '：避免被表格软件当成公式执行（CSV 注入）
 */

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 表格软件会当成公式的开头字符 */
const FORMULA_START = /^[=+\-@\t\r]/

/** 转义单个字段 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  let s = String(value)
  if (typeof value === 'string' && FORMULA_START.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** 多行数据 → CSV 文本（含 BOM） */
export function toCsv(rows: readonly (readonly (string | number | null | undefined)[])[]): string {
  return '﻿' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export const CSV_HEADER = [
  '日期', '时间', '名称', '类型', '地点', '详细地址', '城市', '省份',
  '评分', '花费（元）', '同行人', '标签', '感受', '照片数', '纬度', '经度',
  // 类型专属字段放在最后，不改变原有各列的位置
  ...DETAIL_CSV_HEADER,
] as const

/** 一条记录 → 一行 */
export function activityRow(a: Activity): (string | number | null)[] {
  const d = new Date(a.startTime)
  return [
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
    a.title,
    getTypeConfig(a.type).label,
    a.locationName,
    a.address,
    a.city,
    a.province,
    a.rating > 0 ? a.rating : null,
    a.cost,
    a.companions.join('、'),
    a.tags.join('、'),
    a.note,
    a.photos.length || null,
    a.latitude,
    a.longitude,
    ...detailCsvCells(a),
  ]
}

/** 记录 → CSV 文本（按活动时间从早到晚，方便在表格里按时间往下看） */
export function activitiesToCsv(list: readonly Activity[]): string {
  const sorted = [...list].sort((a, b) => a.startTime - b.startTime)
  return toCsv([CSV_HEADER, ...sorted.map(activityRow)])
}

/** 文件名：ji-yi-2026-records-2026-12-20.csv / ji-yi-records-2026-12-20.csv */
export const csvFileName = (year: number | null, now = new Date()) =>
  `ji-yi-${year ? `${year}-` : ''}records-${formatDateForFile(now)}.csv`
