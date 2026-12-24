import { useRef, useState, type MouseEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, DatePicker, Input, List, Tag } from 'antd-mobile'
import { useWish, useWishStore } from '../store/useWishStore'
import { removeWishWithUndo } from '../store/removeWishWithUndo'
import { getTypeConfig, typeInkStyle } from '../constants/activityTypes'
import { useBack } from '../hooks/useBack'
import { confirmDanger } from '../utils/dialog'
import { toast } from '../utils/toast'
import { emptyWishForm, formatDeadline, parseDeadline, toDeadline, wishToForm } from '../utils/wish'
import { poiToastText, withLocationName, withPoi } from '../utils/locationForm'
import { AMAP_CONFIGURED, type AmapPoi } from '../services/amap'
import PageNavBar from '../components/PageNavBar'
import ListAction from '../components/ListAction'
import LabeledTextArea from '../components/LabeledTextArea'
import NotFoundView from '../components/NotFoundView'
import LocationSearchField from '../components/LocationSearchField'
import TypeSelectorPopup from '../components/TypeSelectorPopup'
import type { Wish, WishFormData } from '../types'

const NOTE_MAX_LENGTH = 300

const DATE_UNITS: Record<string, string> = { year: '年', month: '月', day: '日' }
const renderDateLabel = (type: string, data: number) => `${data}${DATE_UNITS[type] ?? ''}`

/**
 * 新建 / 编辑想去清单中的一项（/wishes/new、/wishes/:id/edit）
 * 截止日期选填：展期、演出期的最后一天，清单里按它排序、快到时标红（见 utils/wish）。
 */
export default function WishFormPage() {
  const { id } = useParams()
  const existing = useWish(id)
  const status = useWishStore((s) => s.status)

  if (id && !existing) {
    if (status === 'loading') return <div className="page-loading">加载中...</div>
    return <NotFoundView title="编辑想去" />
  }
  return <WishForm key={id ?? 'new'} existing={existing} />
}

const normalize = (f: WishFormData): WishFormData => ({
  ...f,
  title: f.title.trim(),
  locationName: f.locationName.trim(),
  address: f.address.trim(),
  note: f.note.trim(),
})

const isSame = (a: WishFormData, b: WishFormData) =>
  (Object.keys(a) as (keyof WishFormData)[]).every((k) => a[k] === b[k])

function WishForm({ existing }: { existing?: Wish }) {
  const navigate = useNavigate()
  const back = useBack('/wishes')
  const addWish = useWishStore((s) => s.addWish)
  const updateWish = useWishStore((s) => s.updateWish)

  const [initial] = useState(() => (existing ? wishToForm(existing) : emptyWishForm()))
  const [form, setForm] = useState(initial)
  const [typePickerVisible, setTypePickerVisible] = useState(false)
  const [deadlinePickerVisible, setDeadlinePickerVisible] = useState(false)
  const savingRef = useRef(false)
  const typeCfg = getTypeConfig(form.type)

  const setField = <K extends keyof WishFormData>(key: K, value: WishFormData[K]) =>
    setForm((f) => ({ ...f, [key]: value }))
  const current = normalize(form)
  const isDirty = !isSame(current, normalize(initial))

  const handlePoiSelect = (poi: AmapPoi) => {
    setForm((f) => withPoi(f, poi))
    const text = poiToastText(poi)
    if (text) toast.success(text)
  }

  const handleBack = async () => {
    if (
      isDirty &&
      !(await confirmDanger({
        title: '提示',
        message: existing ? '确定放弃本次修改？' : '确定不添加了？',
        confirmText: '放弃',
        cancelText: '继续编辑',
      }))
    ) {
      return
    }
    back()
  }

  const handleSave = async () => {
    if (!current.title) {
      toast.info('请填写想去的活动或地点')
      return
    }
    if (savingRef.current) return
    savingRef.current = true
    const ok = existing ? await updateWish(existing.id, current) : (await addWish(current)) !== null
    if (!ok) {
      savingRef.current = false
      return
    }
    toast.success(existing ? '已更新' : '已加入想去清单', 1200)
    if (existing) back()
    else navigate('/wishes', { replace: true })
  }

  /** 去过了：有未保存的修改时先保存，再以它为模板新建记录 */
  const handleDone = async () => {
    if (!existing) return
    if (isDirty && current.title && !(await updateWish(existing.id, current))) return
    navigate(`/activities/new?wish=${encodeURIComponent(existing.id)}`)
  }

  const handleDelete = () => {
    if (!existing) return
    navigate('/wishes', { replace: true })
    void removeWishWithUndo(existing.id)
  }

  // 点击空白区域（非输入控件）时收起软键盘
  const handlePageClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input, textarea, button, .location-search')) return
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  }

  return (
    <div className="page page-form" onClick={handlePageClick}>
      <PageNavBar
        title={existing ? '编辑想去' : '添加想去'}
        onBack={handleBack}
        rightText="保存"
        onClickRight={handleSave}
      />

      <List className="form-list">
        <ListAction
          onClick={() => setTypePickerVisible(true)}
          extra={
            <Tag fill="outline" color="var(--type-ink)" className="type-ink" style={typeInkStyle(typeCfg.color, typeCfg.bg)}>
              {typeCfg.icon} {typeCfg.label}
            </Tag>
          }
        >
          活动类型
        </ListAction>
      </List>

      <List className="form-list form-fields">
        <List.Item prefix="想去哪儿">
          <Input
            aria-label="想去哪儿"
            placeholder="如 某某美术馆特展"
            value={form.title}
            onChange={(v) => setField('title', v)}
            maxLength={50}
            clearable
          />
        </List.Item>

        <LocationSearchField
          value={form.locationName}
          onChange={(v) => setForm((f) => withLocationName(f, v, AMAP_CONFIGURED))}
          onPoiSelect={handlePoiSelect}
        />

        <List.Item prefix="详细地址">
          <Input
            aria-label="详细地址"
            placeholder="选填"
            value={form.address}
            onChange={(v) => setField('address', v)}
            clearable
          />
        </List.Item>

        {/* 整行用按钮：antd 可点击的 List.Item 是没有 href 的 <a>，键盘聚焦不到 */}
        <List.Item
          prefix="截止日期"
          extra={
            form.deadline && (
              <button
                type="button"
                className="wish-form__deadline-clear"
                aria-label="清除截止日期"
                onClick={() => setField('deadline', null)}
              >
                ×
              </button>
            )
          }
        >
          <button
            type="button"
            className={`wish-form__deadline${form.deadline ? '' : ' wish-form__deadline--empty'}`}
            onClick={() => setDeadlinePickerVisible(true)}
          >
            {/* 读屏名称「截止日期：…」，同时包含看得见的文字 */}
            <span className="sr-only">截止日期：</span>
            {form.deadline ? formatDeadline(form.deadline) : '选填，如展览的最后一天'}
          </button>
        </List.Item>

        <List.Item title="备注">
          <LabeledTextArea
            label="备注"
            placeholder="为什么想去、票价、需要预约..."
            value={form.note}
            onChange={(v) => setField('note', v)}
            maxLength={NOTE_MAX_LENGTH}
            rows={3}
            autoSize={{ minRows: 3, maxRows: 8 }}
            showCount
          />
        </List.Item>
      </List>

      <DatePicker
        visible={deadlinePickerVisible}
        onClose={() => setDeadlinePickerVisible(false)}
        title="截止日期"
        precision="day"
        value={(form.deadline && parseDeadline(form.deadline)) || new Date()}
        min={earliestDeadline(form.deadline)}
        max={new Date(new Date().getFullYear() + 5, 11, 31)}
        renderLabel={renderDateLabel}
        onConfirm={(d) => setField('deadline', toDeadline(d))}
      />

      <TypeSelectorPopup
        visible={typePickerVisible}
        onSelect={(t) => setField('type', t)}
        onClose={() => setTypePickerVisible(false)}
      />

      <div className="form-bottom">
        <Button color="danger" block shape="rounded" onClick={handleSave}>
          {existing ? '保存' : '加入想去清单'}
        </Button>
        {existing && (
          <>
            <Button
              block
              shape="rounded"
              color="danger"
              fill="outline"
              className="wish-form__done"
              onClick={handleDone}
            >
              ✅ 去过了，记一笔
            </Button>
            <Button block fill="none" className="wish-form__delete" onClick={handleDelete}>
              删除
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

/** 可选的最早日期：今天；已保存的截止日期更早时（已过期的项）也能保留原值 */
function earliestDeadline(current: string | null): Date {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const d = current ? parseDeadline(current) : null
  return d && d < today ? d : today
}
