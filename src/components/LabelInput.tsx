import { useState } from 'react'
import { Input, List } from 'antd-mobile'
import { addLabels, hasSeparator, labelText, MAX_LABELS, normalizeLabels, type LabelField } from '../utils/labels'

interface LabelInputProps {
  field: LabelField
  title: string
  placeholder: string
  value: string[]
  onChange: (value: string[]) => void
  /** 常用的、尚未选中的项，点击直接加入 */
  suggestions: string[]
}

/**
 * 同行人 / 标签输入：已选的项显示为可移除的小标签，后面接输入框。
 * 输入逗号、顿号等分隔符（标签还包括空格）、按回车或输入框失焦时，把文本加入列表。
 */
export default function LabelInput({ field, title, placeholder, value, onChange, suggestions }: LabelInputProps) {
  const [text, setText] = useState('')
  const full = value.length >= MAX_LABELS

  const commit = (input: string) => {
    setText('')
    if (input.trim()) onChange(addLabels(value, input, field))
  }

  const handleChange = (v: string) => {
    if (hasSeparator(v, field)) commit(v)
    else setText(v)
  }

  return (
    <List.Item prefix={title} className="label-input">
      <div className="label-input__chips">
        {value.map((name) => (
          <span key={name} className="label-chip">
            {labelText(name, field)}
            <button
              type="button"
              className="label-chip__remove"
              aria-label={`移除 ${name}`}
              onClick={() => onChange(value.filter((x) => x !== name))}
            >
              ×
            </button>
          </span>
        ))}
        {!full && (
          <Input
            className="label-input__input"
            aria-label={typeof title === 'string' ? `添加${title}` : undefined}
            value={text}
            placeholder={value.length ? '添加…' : placeholder}
            onChange={handleChange}
            onEnterPress={() => commit(text)}
            onBlur={() => commit(text)}
            enterKeyHint="done"
          />
        )}
      </div>
      {!full && suggestions.length > 0 && (
        <div className="label-input__suggestions">
          {suggestions.map((name) => (
            <button
              type="button"
              key={name}
              className="label-suggestion"
              onClick={() => onChange(normalizeLabels([...value, name], field))}
            >
              + {labelText(name, field)}
            </button>
          ))}
        </div>
      )}
    </List.Item>
  )
}
