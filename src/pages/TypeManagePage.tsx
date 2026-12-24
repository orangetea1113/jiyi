import { useState } from 'react'
import { Dialog, List, SwipeAction } from 'antd-mobile'
import { BUILTIN_TYPES } from '../constants/activityTypes'
import { useTypeStore } from '../store/useTypeStore'
import { countTypeUsage, deleteCustomType } from '../store/deleteCustomType'
import { MAX_CUSTOM_TYPES } from '../utils/customTypes'
import { toast } from '../utils/toast'
import { useBack } from '../hooks/useBack'
import PageNavBar from '../components/PageNavBar'
import ListAction from '../components/ListAction'
import TypeEditorPopup from '../components/TypeEditorPopup'
import type { CustomType } from '../types'

/**
 * 活动类型管理（/types）
 * - 自定义类型：点击编辑，左滑删除（用到它的记录与想去清单改归「其他」）
 * - 内置类型：只读
 */
export default function TypeManagePage() {
  const back = useBack('/profile')
  const custom = useTypeStore((s) => s.types)
  const [editor, setEditor] = useState<{ editing?: CustomType } | null>(null)
  const full = custom.length >= MAX_CUSTOM_TYPES

  const handleDelete = async (t: CustomType) => {
    const usage = countTypeUsage(t.id)
    const used = [usage.activities && `${usage.activities} 条记录`, usage.wishes && `${usage.wishes} 个想去`].filter(Boolean)
    const confirmed = await Dialog.confirm({
      title: `删除「${t.label}」？`,
      content: used.length ? `${used.join('、')}将改归「其他」类型。` : '还没有记录使用这个类型。',
      confirmText: '删除',
      cancelText: '取消',
    })
    if (!confirmed) return
    if (await deleteCustomType(t.id)) toast.success('已删除', 1000)
  }

  return (
    <div className="page page-types">
      <PageNavBar
        title="🗂️ 活动类型"
        onBack={back}
        rightText={full ? undefined : '新建'}
        onClickRight={full ? undefined : () => setEditor({})}
      />

      <div className="section-title">
        自定义（{custom.length}/{MAX_CUSTOM_TYPES}）{custom.length > 0 && ' · 点击编辑，左滑删除'}
      </div>
      {custom.length > 0 ? (
        <List mode="card" className="profile-list">
          {custom.map((t) => (
            <SwipeAction
              key={t.id}
              rightActions={[{ key: 'delete', text: '删除', color: 'danger', onClick: () => void handleDelete(t) }]}
            >
              <ListAction prefix={<TypeIcon icon={t.icon} color={t.color} />} onClick={() => setEditor({ editing: t })}>
                {t.label}
              </ListAction>
            </SwipeAction>
          ))}
        </List>
      ) : (
        <button type="button" className="type-manage__empty" onClick={() => setEditor({})}>
          ＋ 新建一个类型，如「演唱会」「桌游」「运动」
        </button>
      )}

      <div className="section-title">内置</div>
      <List mode="card" className="profile-list">
        {BUILTIN_TYPES.map((t) => (
          <List.Item key={t.value} prefix={<TypeIcon icon={t.icon} color={t.color} />} extra="内置">
            {t.label}
          </List.Item>
        ))}
      </List>

      <TypeEditorPopup visible={editor !== null} editing={editor?.editing} onClose={() => setEditor(null)} />
    </div>
  )
}

function TypeIcon({ icon, color }: { icon: string; color: string }) {
  return (
    <span className="type-manage__icon" style={{ background: `${color}1f` }} aria-hidden="true">
      {icon}
    </span>
  )
}
