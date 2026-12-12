import { Popup } from 'antd-mobile'
import { ACTIVITY_TYPES } from '../constants/activityTypes'
import type { ActivityType } from '../types'

interface TypeSelectorPopupProps {
  visible: boolean
  onSelect: (type: ActivityType) => void
  onClose: () => void
}

/**
 * 类型选择底部弹窗（04 文档页面 2，Step 2.1）
 * - 2×3 网格展示 6 种活动类型
 * - 点击类型后触发回调并关闭弹窗
 * - 底部取消按钮
 */
export default function TypeSelectorPopup({
  visible,
  onSelect,
  onClose,
}: TypeSelectorPopupProps) {
  return (
    <Popup
      visible={visible}
      onMaskClick={onClose}
      onClose={onClose}
      position="bottom"
      showCloseButton
      bodyClassName="type-selector-popup"
    >
      <div className="type-selector">
        <div className="type-selector__title">≡ 选择活动类型</div>
        <div className="type-selector__grid">
          {ACTIVITY_TYPES.map((t) => (
            <div
              key={t.value}
              className="type-selector__item"
              onClick={() => {
                onSelect(t.value)
                onClose()
              }}
            >
              <div
                className="type-selector__icon"
                style={{ background: t.bg }}
              >
                {t.icon}
              </div>
              <span className="type-selector__label">{t.label}</span>
            </div>
          ))}
        </div>
        <div className="type-selector__cancel">
          <button onClick={onClose}>取 消</button>
        </div>
      </div>
    </Popup>
  )
}
