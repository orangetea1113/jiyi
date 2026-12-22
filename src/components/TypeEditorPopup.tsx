import { useState } from 'react'
import { Button, Input, Popup } from 'antd-mobile'
import { typeBg, typeInkStyle } from '../constants/activityTypes'
import { useActivityTypes } from '../hooks/useActivityTypes'
import { useTypeStore } from '../store/useTypeStore'
import {
  firstGrapheme,
  MAX_TYPE_LABEL,
  normalizeTypeLabel,
  TYPE_COLORS,
  TYPE_ICONS,
  typeLabelError,
} from '../utils/customTypes'
import { toast } from '../utils/toast'
import type { CustomType } from '../types'

interface TypeEditorPopupProps {
  visible: boolean
  /** 编辑已有类型；不传为新建 */
  editing?: CustomType
  onClose: () => void
  /** 保存成功后回调（新建时传入新类型） */
  onSaved?: (type: CustomType) => void
}

/** 新建 / 编辑自定义类型：名称、图标、颜色，带实时预览 */
export default function TypeEditorPopup(props: TypeEditorPopupProps) {
  return (
    <Popup
      visible={props.visible}
      onMaskClick={props.onClose}
      onClose={props.onClose}
      position="bottom"
      showCloseButton
      bodyClassName="type-selector-popup"
      destroyOnClose
    >
      {/* key：每次打开都从传入的类型重新初始化 */}
      {props.visible && <TypeEditor key={props.editing?.id ?? 'new'} {...props} />}
    </Popup>
  )
}

function TypeEditor({ editing, onClose, onSaved }: TypeEditorPopupProps) {
  const types = useActivityTypes()
  const addType = useTypeStore((s) => s.addType)
  const updateType = useTypeStore((s) => s.updateType)
  const [label, setLabel] = useState(editing?.label ?? '')
  const [icon, setIcon] = useState<string>(editing?.icon ?? TYPE_ICONS[0])
  const [customIcon, setCustomIcon] = useState('')
  const [color, setColor] = useState<string>(editing?.color ?? TYPE_COLORS[0])
  const [saving, setSaving] = useState(false)

  const preview = normalizeTypeLabel(label) || '新类型'

  const handleSave = async () => {
    const error = typeLabelError(label, types, editing?.id)
    if (error) {
      toast.info(error)
      return
    }
    setSaving(true)
    const data = { label: normalizeTypeLabel(label), icon, color }
    if (editing) {
      const ok = await updateType(editing.id, data)
      setSaving(false)
      if (!ok) return
      toast.success('已保存', 1000)
      onSaved?.({ ...editing, ...data })
    } else {
      const created = await addType(data)
      setSaving(false)
      if (!created) return
      toast.success(`已添加「${created.label}」`, 1000)
      onSaved?.(created)
    }
    onClose()
  }

  return (
    <div className="type-editor" role="dialog" aria-modal="true" aria-labelledby="type-editor-title">
      <h2 id="type-editor-title" className="type-selector__title">{editing ? '编辑类型' : '新建类型'}</h2>

      <div className="type-editor__preview">
        <div className="type-selector__icon" style={{ background: typeBg(color) }}>
          {icon}
        </div>
        <span className="type-editor__tag type-ink" style={{ ...typeInkStyle(color), background: typeBg(color) }}>
          {icon} {preview}
        </span>
      </div>

      <div className="type-editor__field">
        <span className="type-editor__label">名称</span>
        <Input
          aria-label="类型名称"
          placeholder={`如 演唱会、桌游，最多 ${MAX_TYPE_LABEL} 个字`}
          value={label}
          onChange={setLabel}
          maxLength={MAX_TYPE_LABEL}
          clearable
        />
      </div>

      <div className="type-editor__field type-editor__field--top">
        <span className="type-editor__label">图标</span>
        <div className="type-editor__icons">
          {TYPE_ICONS.map((i) => (
            <button
              type="button"
              key={i}
              className={`type-editor__icon${icon === i ? ' is-active' : ''}`}
              onClick={() => setIcon(i)}
            >
              {i}
            </button>
          ))}
          <Input
            className="type-editor__icon-input"
            aria-label="自定义图标"
            placeholder="其他"
            value={customIcon}
            onChange={(v) => {
              const g = firstGrapheme(v)
              setCustomIcon(g)
              if (g) setIcon(g)
            }}
          />
        </div>
      </div>

      <div className="type-editor__field">
        <span className="type-editor__label">颜色</span>
        <div className="type-editor__colors">
          {TYPE_COLORS.map((c) => (
            <button
              type="button"
              key={c}
              aria-label={`颜色 ${c}`}
              className={`type-editor__color${color === c ? ' is-active' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </div>

      <Button block color="danger" shape="rounded" loading={saving} onClick={handleSave}>
        {editing ? '保存' : '添加'}
      </Button>
    </div>
  )
}
