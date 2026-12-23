import type { Activity } from '../types'

/**
 * 同行人、自定义标签、卡司（演出）、艺术家 / 主题（展览）：都是记录上的一组短文本。
 * 前两项在 Activity.companions / tags，后两项在类型专属字段 details 里（见 utils/details）。
 *
 * - 每项去掉首尾空白、合并连续空白；标签去掉开头的「#」（展示时再加）
 * - 同一条记录内去重：不区分大小写与全角半角（「Tom」「ｔｏｍ」视为同一个），保留先出现的写法
 * - 单项最长 MAX_LABEL_LENGTH 个字，每条记录最多 MAX_LABELS 项
 */

export type LabelField = 'companions' | 'tags' | 'cast' | 'artists'

export const MAX_LABEL_LENGTH = 20
export const MAX_LABELS = 10

/**
 * 输入时的分隔符：中英文逗号、顿号、分号、换行；
 * 标签另外按空格分隔（方便输入「#约会 #二刷」），名字类不按空格分隔（英文名字里可能有空格）
 */
const NAME_SEPARATORS = /[,，、;；\n]/
const SEPARATORS: Record<LabelField, RegExp> = {
  companions: NAME_SEPARATORS,
  tags: /[,，、;；\s]/,
  cast: NAME_SEPARATORS,
  artists: NAME_SEPARATORS,
}

/** 记录上某一组的值 */
export function labelValues(a: Activity, field: LabelField): readonly string[] {
  switch (field) {
    case 'companions':
      return a.companions
    case 'tags':
      return a.tags
    case 'cast':
      return a.details.performance?.cast ?? []
    case 'artists':
      return a.details.exhibition?.artists ?? []
  }
}

/** 去重用的键 */
export const labelKey = (s: string) => s.normalize('NFKC').toLowerCase()

/** 规整单项；规整后为空时返回空串 */
export function normalizeLabel(text: string, field: LabelField): string {
  let s = text.replace(/\s+/g, ' ').trim()
  if (field === 'tags') s = s.replace(/^[#＃]+/, '').trim()
  return Array.from(s).slice(0, MAX_LABEL_LENGTH).join('').trim()
}

/** 规整一组（导入、草稿等外部数据也走这里）：非字符串忽略，去空、去重、限制数量 */
export function normalizeLabels(v: unknown, field: LabelField): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of v) {
    if (typeof item !== 'string') continue
    const s = normalizeLabel(item, field)
    const key = labelKey(s)
    if (!s || seen.has(key)) continue
    seen.add(key)
    out.push(s)
    if (out.length >= MAX_LABELS) break
  }
  return out
}

/** 把输入框里的文本（可能用逗号等分隔了多项）追加到列表 */
export const addLabels = (list: readonly string[], input: string, field: LabelField) =>
  normalizeLabels([...list, ...input.split(SEPARATORS[field])], field)

/** 输入框文本里是否包含分隔符（包含时立即拆分成标签） */
export const hasSeparator = (input: string, field: LabelField) => SEPARATORS[field].test(input)

export interface LabelStat {
  name: string
  count: number
  /** 最近一次出现的活动时间 */
  lastTime: number
}

/** 统计所有记录中各项出现的次数（不区分大小写合并，名称取最近一次的写法），按次数、最近使用排序 */
export function countLabels(activities: readonly Activity[], field: LabelField): LabelStat[] {
  const stats = new Map<string, LabelStat>()
  for (const a of activities) {
    for (const name of labelValues(a, field)) {
      const key = labelKey(name)
      const s = stats.get(key)
      if (!s) stats.set(key, { name, count: 1, lastTime: a.startTime })
      else {
        s.count++
        if (a.startTime > s.lastTime) {
          s.lastTime = a.startTime
          s.name = name
        }
      }
    }
  }
  return [...stats.values()].sort((a, b) => b.count - a.count || b.lastTime - a.lastTime)
}

/** 表单里的快捷选项：常用的、尚未选中的若干项 */
export function labelSuggestions(
  activities: readonly Activity[],
  field: LabelField,
  selected: readonly string[],
  limit = 6,
): string[] {
  const chosen = new Set(selected.map(labelKey))
  return countLabels(activities, field)
    .filter((s) => !chosen.has(labelKey(s.name)))
    .slice(0, limit)
    .map((s) => s.name)
}

/** 展示：自定义标签带「#」 */
export const labelText = (name: string, field: LabelField) => (field === 'tags' ? `#${name}` : name)

/** 记录是否包含某项（列表页按同行人 / 标签 / 卡司 / 艺术家筛选） */
export const hasLabel = (a: Activity, field: LabelField, name: string) =>
  labelValues(a, field).some((x) => labelKey(x) === labelKey(name))
