import { useState } from 'react'
import { Popup } from 'antd-mobile'
import { useActivityTypes } from '../hooks/useActivityTypes'
import { useTypeStore } from '../store/useTypeStore'
import { MAX_CUSTOM_TYPES } from '../utils/customTypes'
import TypeEditorPopup from './TypeEditorPopup'
import type { ActivityType } from '../types'

interface TypeSelectorPopupProps {
  visible: boolean
  onSelect: (type: ActivityType) => void
  onClose: () => void
}

/**
 * 类型选择底部弹窗（04 文档页面 2，Step 2.1）
 * - 3 列网格展示所有活动类型（含自定义）
 * - 点击类型后触发回调并关闭弹窗
 * - 最后一格「新建类型」：新建后直接选中
 * - 底部取消按钮
 */
export default function TypeSelectorPopup({ visible, onSelect, onClose }: TypeSelectorPopupProps) {
  const types = useActivityTypes()
  const customCount = useTypeStore((s) => s.types.length)
  const [editorVisible, setEditorVisible] = useState(false)

  return (
    <>
      <Popup
        visible={visible}
        onMaskClick={onClose}
        onClose={onClose}
        position="bottom"
        showCloseButton
        bodyClassName="type-selector-popup"
      >
        <div className="type-selector" role="dialog" aria-modal="true" aria-labelledby="type-selector-title">
          <h2 id="type-selector-title" className="type-selector__title">≡ 选择活动类型</h2>
          <div className="type-selector__grid">
            {types.map((t) => (
              <button
                type="button"
                key={t.value}
                className="type-selector__item"
                onClick={() => {
                  onSelect(t.value)
                  onClose()
                }}
              >
                <span className="type-selector__icon" style={{ background: t.bg }} aria-hidden="true">
                  {t.icon}
                </span>
                <span className="type-selector__label">{t.label}</span>
              </button>
            ))}
            {customCount < MAX_CUSTOM_TYPES && (
              <button type="button" className="type-selector__item" onClick={() => setEditorVisible(true)}>
                <span className="type-selector__icon type-selector__icon--add" aria-hidden="true">＋</span>
                <span className="type-selector__label">新建类型</span>
              </button>
            )}
          </div>
          <div className="type-selector__cancel">
            <button onClick={onClose}>取 消</button>
          </div>
        </div>
      </Popup>

      <TypeEditorPopup
        visible={editorVisible}
        onClose={() => setEditorVisible(false)}
        onSaved={(t) => {
          onSelect(t.id)
          onClose()
        }}
      />
    </>
  )
}
