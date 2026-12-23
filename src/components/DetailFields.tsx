import { useId, useState } from 'react'
import { Input, List } from 'antd-mobile'
import type { Activity, ActivityDetails, ActivityType } from '../types'
import {
  emptyEscapeRoom,
  emptyExhibition,
  emptyPerformance,
  emptyScriptKill,
  ESCAPE_RESULTS,
  NAME_MAX_LENGTH,
  parseNumberInput,
  PERFORMANCE_GENRES,
  sanitizeHoursInput,
  sanitizeMinutesInput,
  SCARE_LEVELS,
  scriptResults,
  SCRIPT_GENRES,
  SEAT_MAX_LENGTH,
  type Choice,
} from '../utils/details'
import { labelSuggestions } from '../utils/labels'
import LabelInput from './LabelInput'

interface DetailFieldsProps {
  type: ActivityType
  details: ActivityDetails
  onChange: (details: ActivityDetails) => void
  /** 全部记录：卡司、艺术家的常用推荐 */
  activities: readonly Activity[]
}

/**
 * 记录表单里的类型专属字段（规则见 utils/details）。
 * details 里可能同时有多个类型的内容（编辑中切换过类型），这里只显示、修改当前类型的一组。
 */
export default function DetailFields({ type, details, onChange, activities }: DetailFieldsProps) {
  switch (type) {
    case 'performance': {
      const d = details.performance ?? emptyPerformance()
      const set = (patch: Partial<typeof d>) => onChange({ ...details, performance: { ...d, ...patch } })
      return (
        <>
          <ChoiceItem label="演出种类" choices={PERFORMANCE_GENRES} value={d.genre} onChange={(genre) => set({ genre })} />
          <LabelInput
            field="cast"
            title="卡司"
            placeholder="演员名字，用逗号分隔"
            value={d.cast}
            onChange={(cast) => set({ cast })}
            suggestions={labelSuggestions(activities, 'cast', d.cast)}
          />
          <TextItem label="座位" placeholder="如 一楼 5 排 12 座" maxLength={SEAT_MAX_LENGTH} value={d.seat} onChange={(seat) => set({ seat })} />
        </>
      )
    }
    case 'escape_room': {
      const d = details.escape_room ?? emptyEscapeRoom()
      const set = (patch: Partial<typeof d>) => onChange({ ...details, escape_room: { ...d, ...patch } })
      return (
        <>
          <ChoiceItem label="结果" choices={ESCAPE_RESULTS} value={d.cleared} onChange={(cleared) => set({ cleared })} />
          <NumberItem label="用时" unit="分钟" sanitize={sanitizeMinutesInput} value={d.minutes} onChange={(minutes) => set({ minutes })} />
          <ChoiceItem label="恐怖程度" choices={SCARE_LEVELS} value={d.scare} onChange={(scare) => set({ scare })} />
        </>
      )
    }
    case 'script_kill': {
      const d = details.script_kill ?? emptyScriptKill()
      const set = (patch: Partial<typeof d>) => onChange({ ...details, script_kill: { ...d, ...patch } })
      return (
        <>
          <ChoiceItem label="本子类型" choices={SCRIPT_GENRES} value={d.genre} onChange={(genre) => set({ genre })} />
          <TextItem label="我的角色" placeholder="扮演的角色名" maxLength={NAME_MAX_LENGTH} value={d.role} onChange={(role) => set({ role })} />
          <List.Item prefix="凶手">
            <label className="detail-check">
              <input type="checkbox" checked={d.murderer} onChange={(e) => set({ murderer: e.target.checked })} />
              我是凶手
            </label>
          </List.Item>
          <ChoiceItem label="结果" choices={scriptResults(d.murderer)} value={d.won} onChange={(won) => set({ won })} />
          <NumberItem label="时长" unit="小时" sanitize={sanitizeHoursInput} decimal value={d.hours} onChange={(hours) => set({ hours })} />
          <TextItem label="DM" placeholder="主持人" maxLength={NAME_MAX_LENGTH} value={d.dm} onChange={(dm) => set({ dm })} />
        </>
      )
    }
    case 'exhibition': {
      const d = details.exhibition ?? emptyExhibition()
      return (
        <LabelInput
          field="artists"
          title="艺术家"
          placeholder="艺术家或主题，用逗号分隔"
          value={d.artists}
          onChange={(artists) => onChange({ ...details, exhibition: { artists } })}
          suggestions={labelSuggestions(activities, 'artists', d.artists)}
        />
      )
    }
    default:
      return null
  }
}

/** 单选：一排按钮，再点一次已选中的取消选择 */
function ChoiceItem<T>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string
  choices: readonly Choice<T>[]
  value: T | null
  onChange: (value: T | null) => void
}) {
  const labelId = useId()
  return (
    <List.Item prefix={<span id={labelId}>{label}</span>}>
      <div className="detail-choices" role="group" aria-labelledby={labelId}>
        {choices.map((c) => (
          <button
            type="button"
            key={String(c.value)}
            className="detail-choice"
            aria-pressed={c.value === value}
            onClick={() => onChange(c.value === value ? null : c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>
    </List.Item>
  )
}

function TextItem({
  label,
  placeholder,
  maxLength,
  value,
  onChange,
}: {
  label: string
  placeholder: string
  maxLength: number
  value: string
  onChange: (value: string) => void
}) {
  return (
    <List.Item prefix={label}>
      <Input aria-label={label} placeholder={placeholder} value={value} onChange={onChange} maxLength={maxLength} clearable />
    </List.Item>
  )
}

/**
 * 数字输入：输入框保留原始文本（允许「3.」这样的中间状态），表单里存解析后的数字。
 * 外部改了值（如恢复草稿）时，文本跟着更新。
 */
function NumberItem({
  label,
  unit,
  sanitize,
  decimal = false,
  value,
  onChange,
}: {
  label: string
  unit: string
  sanitize: (s: string) => string
  decimal?: boolean
  value: number | null
  onChange: (value: number | null) => void
}) {
  const [text, setText] = useState(() => (value === null ? '' : String(value)))
  if (parseNumberInput(text) !== value) setText(value === null ? '' : String(value))

  return (
    <List.Item prefix={label} extra={unit}>
      <Input
        aria-label={`${label}（${unit}）`}
        placeholder="选填"
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={text}
        onChange={(v) => {
          const t = sanitize(v)
          setText(t)
          onChange(parseNumberInput(t))
        }}
        clearable
      />
    </List.Item>
  )
}
