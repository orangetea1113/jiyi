import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Button,
  DatePicker,
  Dialog,
  ImageUploader,
  Input,
  List,
  Rate,
  Tag,
  type DatePickerProps,
  type ImageUploadItem,
} from 'antd-mobile'
import { useActivity, useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, isActivityType, typeInkStyle } from '../constants/activityTypes'
import { formatDateTime, formatRelative } from '../utils/date'
import { clearDraft, loadDraft, saveDraft } from '../utils/draft'
import { repeatFormData } from '../utils/repeat'
import { costToInput, parseCostInput, sanitizeCostInput } from '../utils/cost'
import { labelSuggestions } from '../utils/labels'
import LabelInput from '../components/LabelInput'
import DetailFields from '../components/DetailFields'
import { normalizeDetails } from '../utils/details'
import { poiToastText, withLocationName, withPoi } from '../utils/locationForm'
import { wishToActivityForm } from '../utils/wish'
import { useWish, useWishStore } from '../store/useWishStore'
import { toast } from '../utils/toast'
import { confirmDanger } from '../utils/dialog'
import { useBack } from '../hooks/useBack'
import { usePhotoUrls } from '../hooks/usePhotoUrls'
import { addPhoto, peekPhotoUrl } from '../store/photos'
import { isQuotaError } from '../store/db'
import { isStoredPhoto } from '../utils/photoRef'
import LocationSearchField from '../components/LocationSearchField'
import NotFoundView from '../components/NotFoundView'
import { AMAP_CONFIGURED, type AmapPoi } from '../services/amap'
import type { Activity, ActivityFormData, ActivityType, Wish } from '../types'
import PageNavBar from '../components/PageNavBar'
import ListAction from '../components/ListAction'
import LabeledTextArea from '../components/LabeledTextArea'
import TypeSelectorPopup from '../components/TypeSelectorPopup'

const MAX_PHOTOS = 9
const NOTE_MAX_LENGTH = 500
const DEFAULT_TITLE = '未命名活动'

/** 日期选择器各列加上单位：2026年 / 8月 / 15日 / 14时 / 30分 */
const DATE_UNITS: Partial<Record<string, string>> = {
  year: '年',
  month: '月',
  day: '日',
  hour: '时',
  minute: '分',
}
const renderDateLabel: DatePickerProps['renderLabel'] = (type, data) =>
  `${type === 'hour' || type === 'minute' ? String(data).padStart(2, '0') : data}${DATE_UNITS[type] ?? ''}`

/**
 * 新建/编辑记录页
 *
 * 外层负责解析路由：编辑不存在的记录时展示「不存在」，
 * 新建时校验 URL 中的 type（非法值回退为「其他」）；
 * ?from=<id> 表示「再记一次」，以该记录为模板（记录不存在时按普通新建处理）；
 * ?wish=<id> 表示想去清单里的一项「去过了」，以它为模板，保存后从清单移除。
 */
export default function ActivityFormPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const existing = useActivity(id)
  const source = useActivity(id ? undefined : (searchParams.get('from') ?? undefined))
  const wishId = id ? null : searchParams.get('wish')
  const wish = useWish(wishId ?? undefined)
  const wishStatus = useWishStore((s) => s.status)
  // 想去清单还在读取：等一下，避免先按普通新建初始化（还会询问恢复草稿）
  if (wishId && !wish && wishStatus === 'loading') return <div className="page-loading">加载中...</div>

  if (id && !existing) return <NotFoundView title="编辑记录" />

  const rawType = searchParams.get('type')
  const type: ActivityType =
    existing?.type ?? source?.type ?? wish?.type ?? (isActivityType(rawType) ? rawType : 'other')

  // key 保证在 新建 ↔ 编辑 / 不同记录之间切换时重新初始化表单
  return (
    <ActivityForm
      key={id ?? (source ? `repeat-${source.id}` : wish ? `wish-${wish.id}` : `new-${type}`)}
      existing={existing}
      source={source}
      wish={wish}
      type={type}
    />
  )
}

function toFormData(
  existing: Activity | undefined,
  source: Activity | undefined,
  wish: Wish | undefined,
  type: ActivityType,
): ActivityFormData {
  if (source) return repeatFormData(source)
  if (wish) return wishToActivityForm(wish)
  if (existing) {
    const { title, startTime, locationName, address, latitude, longitude } = existing
    const { province, city, rating, cost, companions, tags, note, details, photos } = existing
    return {
      title, type: existing.type, startTime, locationName, address, latitude, longitude,
      province, city, rating, cost, companions, tags, note, details, photos,
    }
  }
  const now = new Date()
  now.setSeconds(0, 0) // 选择器精度为分钟
  return {
    title: '',
    type,
    startTime: now.getTime(),
    locationName: '',
    address: '',
    latitude: null,
    longitude: null,
    province: null,
    city: null,
    rating: 0,
    cost: null,
    companions: [],
    tags: [],
    note: '',
    details: {},
    photos: [],
  }
}

/**
 * 去掉首尾空白后的最终数据。
 * 类型专属字段只取当前类型的一组（表单里可能留着切换前其它类型填的内容，切回去还能看到）
 */
const normalize = (form: ActivityFormData): ActivityFormData => ({
  ...form,
  title: form.title.trim(),
  locationName: form.locationName.trim(),
  address: form.address.trim(),
  note: form.note.trim(),
  details: normalizeDetails(form.details, form.type),
})

const isSameForm = (a: ActivityFormData, b: ActivityFormData) =>
  (Object.keys(a) as (keyof ActivityFormData)[]).every((k) => {
    const x = a[k]
    const y = b[k]
    if (k === 'details') return JSON.stringify(x) === JSON.stringify(y)
    return Array.isArray(x) && Array.isArray(y) ? x.join('\n') === y.join('\n') : x === y
  })

/** 压缩并存入照片库；extra 保存照片引用（id），url / thumbnailUrl 仅用于显示 */
async function uploadPhoto(file: File): Promise<ImageUploadItem> {
  try {
    const { id, url } = await addPhoto(file)
    return { key: id, url, thumbnailUrl: peekPhotoUrl(id, 'thumb'), extra: id }
  } catch (err) {
    toast.fail(
      isQuotaError(err)
        ? '存储空间不足，照片未能保存'
        : err instanceof Error
          ? err.message
          : '图片处理失败',
    )
    throw err
  }
}

interface ActivityFormProps {
  existing?: Activity
  /** 再记一次的模板记录 */
  source?: Activity
  /** 「去过了」的想去清单项 */
  wish?: Wish
  type: ActivityType
}

function ActivityForm({ existing, source, wish, type }: ActivityFormProps) {
  const navigate = useNavigate()
  const isEdit = Boolean(existing)
  const back = useBack(existing ? `/activities/${existing.id}` : '/')
  const addActivity = useActivityStore((s) => s.addActivity)
  const allActivities = useActivityStore((s) => s.activities)
  const updateActivity = useActivityStore((s) => s.updateActivity)

  // 初始快照：用于脏检测（只在挂载时计算一次）
  const [initial] = useState(() => toFormData(existing, source, wish, type))
  const [form, setForm] = useState(initial)
  // 照片引用（照片库 id 或内联 URL），显示用的 URL 异步读取
  const [photoRefs, setPhotoRefs] = useState(initial.photos)
  const photoUrls = usePhotoUrls(photoRefs, 'full')
  const thumbUrls = usePhotoUrls(photoRefs, 'thumb')
  const photoItems: ImageUploadItem[] = photoRefs.map((ref, i) => ({
    // 示例数据的内联图片可能重复，用位置区分
    key: isStoredPhoto(ref) ? ref : `inline-${i}`,
    url: photoUrls[i] ?? '',
    thumbnailUrl: thumbUrls[i],
    extra: ref,
  }))
  const handlePhotosChange = (items: ImageUploadItem[]) =>
    setPhotoRefs(items.map((it) => it.extra as string).filter(Boolean))

  // 花费输入框的原始文本（允许「12.」这样的中间状态），保存时再解析
  const [costText, setCostText] = useState(() => costToInput(initial.cost))

  const typeCfg = getTypeConfig(form.type)

  const [pickerVisible, setPickerVisible] = useState(false)
  const [typePickerVisible, setTypePickerVisible] = useState(false)
  const savingRef = useRef(false)

  const setField = <K extends keyof ActivityFormData>(key: K, value: ActivityFormData[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const current = normalize({ ...form, photos: photoRefs, cost: parseCostInput(costText) })
  const isDirty = !isSameForm(current, normalize(initial))

  // ── 草稿（仅新建）：见 utils/draft ──
  // 检查完已有草稿（恢复或丢弃）之前不自动保存，以免覆盖上次的草稿
  const [draftChecked, setDraftChecked] = useState(isEdit)
  // 已保存成功或确认放弃：不再写草稿
  const finishedRef = useRef(false)
  // 尚未写入的最新表单内容（防抖期间切到后台时立即写入）
  const pendingDraftRef = useRef<ActivityFormData | null>(null)
  const draftPromptedRef = useRef(false)

  useEffect(() => {
    if (isEdit || draftPromptedRef.current) return
    draftPromptedRef.current = true // StrictMode 下 effect 会执行两次，只询问一次
    void (async () => {
      const draft = await loadDraft().catch(() => null)
      if (draft) {
        const label = draft.data.title.trim() || `${getTypeConfig(draft.data.type).label}记录`
        const restore = await Dialog.confirm({
          title: '恢复草稿？',
          content: `上次有一条未保存的「${label}」（${formatRelative(draft.savedAt)}），是否继续编辑？`,
          confirmText: '恢复',
          cancelText: '不用了',
        })
        if (restore) {
          setForm(draft.data)
          setPhotoRefs(draft.data.photos)
          setCostText(costToInput(draft.data.cost))
        } else {
          await clearDraft()
        }
      }
      setDraftChecked(true)
    })()
  }, [isEdit])

  // 表单有改动时防抖保存；改回初始状态时清除
  useEffect(() => {
    if (isEdit || !draftChecked || finishedRef.current) return
    if (!isDirty) {
      pendingDraftRef.current = null
      void clearDraft()
      return
    }
    pendingDraftRef.current = current
    const timer = setTimeout(() => {
      pendingDraftRef.current = null
      if (!finishedRef.current) void saveDraft(current)
    }, 800)
    return () => clearTimeout(timer)
    // current 每次渲染都是新对象，依赖其来源 form / photoRefs / costText 即可
  }, [isEdit, draftChecked, isDirty, form, photoRefs, costText])

  // 切到后台（去选照片、切换应用）或离开页面（如系统返回手势）时立即写入，不等防抖
  useEffect(() => {
    if (isEdit) return
    const flush = () => {
      const data = pendingDraftRef.current
      if (!data || finishedRef.current) return
      pendingDraftRef.current = null
      void saveDraft(data)
    }
    const onVisibility = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [isEdit])

  // ── 地点：手动修改名称后，之前搜索得到的坐标不再可信 ──
  const handleLocationInput = (value: string) => setForm((f) => withLocationName(f, value, AMAP_CONFIGURED))

  // 选中高德 POI → 回填坐标与省市区（地址仅在为空时填充，尊重手动输入）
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
        message: isEdit ? '确定放弃本次修改？' : '确定放弃本次记录？',
        confirmText: '放弃',
        cancelText: '继续编辑',
      }))
    ) {
      return
    }
    if (!isEdit) {
      finishedRef.current = true
      void clearDraft()
    }
    back()
  }

  const handleSave = async () => {
    if (savingRef.current) return // 防止连点重复保存
    savingRef.current = true

    const data = { ...current, title: current.title || DEFAULT_TITLE }

    const saved = existing
      ? await updateActivity(existing.id, data)
      : (await addActivity(data)) !== null
    if (!saved) {
      // 写入失败：store 已提示原因（如存储空间不足），留在当前页让用户调整
      savingRef.current = false
      return
    }
    if (!isEdit) {
      finishedRef.current = true
      void clearDraft()
    }
    if (existing) {
      toast.success('已更新', 1200)
      back()
      return
    }
    navigate('/', { replace: true })
    if (wish) {
      // 想去清单里的这一项已经去过了：离开页面后再从清单移除（否则本页会因清单变化而重新初始化）。
      // 移除失败时 store 已提示，记录本身已保存
      const removed = await useWishStore.getState().removeWish(wish.id)
      toast.success(removed ? '已记录，并从想去清单移除' : '已记录', 1200)
    } else {
      toast.success('已记录', 1200)
    }
  }

  // 点击空白区域（非输入控件）时收起软键盘
  const handlePageClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (
      target.closest(
        'input, textarea, button, .adm-image-uploader, .adm-picker, .adm-image-viewer-content, .location-search',
      )
    ) {
      return
    }
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  }

  const thisYear = new Date().getFullYear()

  return (
    <div className="page page-form" onClick={handlePageClick}>
      <PageNavBar
        title={isEdit ? '编辑记录' : source ? '再记一次' : wish ? '去过了' : '新建记录'}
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
        <List.Item prefix="活动名称">
          <Input
            aria-label="活动名称"
            placeholder="如《不眠之夜》沉浸式剧场"
            value={form.title}
            onChange={(v) => setField('title', v)}
            maxLength={50}
            clearable
          />
        </List.Item>

        <DetailFields
          type={form.type}
          details={form.details}
          onChange={(details) => setField('details', details)}
          activities={allActivities}
        />

        <ListAction prefix="活动时间" onClick={() => setPickerVisible(true)} className="form-list__time">
          {formatDateTime(form.startTime)}
        </ListAction>

        <LocationSearchField
          value={form.locationName}
          onChange={handleLocationInput}
          onPoiSelect={handlePoiSelect}
        />

        <List.Item prefix="详细地址">
          <Input
            aria-label="详细地址"
            placeholder="如 黄浦区人民大道 201 号"
            value={form.address}
            onChange={(v) => setField('address', v)}
            clearable
          />
        </List.Item>

        {form.latitude != null && form.longitude != null && (
          <div className="location-hint">
            ✅ 已获取定位
            {form.province && ` · ${form.province}${form.city && form.city !== form.province ? ` ${form.city}` : ''}`}
            ，将显示在足迹地图
          </div>
        )}

        <List.Item prefix="我的评分">
          <Rate className="form-rate" value={form.rating} onChange={(v) => setField('rating', v)} />
        </List.Item>

        <List.Item prefix="花费" extra="元" className="form-list__cost">
          <Input
            aria-label="花费"
            placeholder="选填，免费填 0"
            inputMode="decimal"
            value={costText}
            onChange={(v) => setCostText(sanitizeCostInput(v))}
            clearable
          />
        </List.Item>

        <LabelInput
          field="companions"
          title="同行人"
          placeholder="和谁一起？用逗号分隔"
          value={form.companions}
          onChange={(v) => setField('companions', v)}
          suggestions={labelSuggestions(allActivities, 'companions', form.companions)}
        />

        <LabelInput
          field="tags"
          title="标签"
          placeholder="如 二刷、约会，空格分隔"
          value={form.tags}
          onChange={(v) => setField('tags', v)}
          suggestions={labelSuggestions(allActivities, 'tags', form.tags)}
        />

        <List.Item title="我的感受">
          <LabeledTextArea
            label="我的感受"
            placeholder="记录你的真实感受..."
            value={form.note}
            onChange={(v) => setField('note', v)}
            maxLength={NOTE_MAX_LENGTH}
            rows={3}
            autoSize={{ minRows: 3, maxRows: 8 }}
            showCount
          />
        </List.Item>

        <List.Item title="添加照片">
          <ImageUploader
            className="form-uploader"
            value={photoItems}
            onChange={handlePhotosChange}
            upload={uploadPhoto}
            maxCount={MAX_PHOTOS}
            multiple
            onCountExceed={(n) => toast.info(`最多 ${MAX_PHOTOS} 张，已忽略多选的 ${n} 张`)}
          />
        </List.Item>
      </List>

      <DatePicker
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title="选择活动时间"
        precision="minute"
        value={new Date(form.startTime)}
        min={new Date(2000, 0, 1)}
        max={new Date(thisYear + 5, 11, 31)}
        renderLabel={renderDateLabel}
        onConfirm={(d) => setField('startTime', d.getTime())}
      />

      <TypeSelectorPopup
        visible={typePickerVisible}
        onSelect={(t) => setField('type', t)}
        onClose={() => setTypePickerVisible(false)}
      />

      <div className="form-bottom">
        <Button color="danger" block shape="rounded" onClick={handleSave}>
          保存记录
        </Button>
      </div>
    </div>
  )
}
