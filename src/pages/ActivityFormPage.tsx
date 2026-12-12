import { useRef, useState, type MouseEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Button,
  DatePicker,
  ImageUploader,
  Input,
  List,
  Rate,
  Tag,
  TextArea,
  type DatePickerProps,
  type ImageUploadItem,
} from 'antd-mobile'
import { useActivity, useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, isActivityType } from '../constants/activityTypes'
import { formatDateTime } from '../utils/date'
import { compressImage } from '../utils/image'
import { toast } from '../utils/toast'
import { confirmDanger } from '../utils/dialog'
import { useBack } from '../hooks/useBack'
import LocationSearchField from '../components/LocationSearchField'
import NotFoundView from '../components/NotFoundView'
import { AMAP_CONFIGURED, type AmapPoi } from '../services/amap'
import type { Activity, ActivityFormData, ActivityType } from '../types'
import PageNavBar from '../components/PageNavBar'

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
 * 新建时校验 URL 中的 type（非法值回退为「其他」）。
 */
export default function ActivityFormPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const existing = useActivity(id)

  if (id && !existing) return <NotFoundView title="编辑记录" />

  const rawType = searchParams.get('type')
  const type: ActivityType = existing?.type ?? (isActivityType(rawType) ? rawType : 'other')

  // key 保证在 新建 ↔ 编辑 / 不同记录之间切换时重新初始化表单
  return <ActivityForm key={id ?? `new-${type}`} existing={existing} type={type} />
}

function toFormData(existing: Activity | undefined, type: ActivityType): ActivityFormData {
  if (existing) {
    const { title, startTime, locationName, address, latitude, longitude } = existing
    const { province, city, rating, note, photos } = existing
    return {
      title, type: existing.type, startTime, locationName, address, latitude, longitude,
      province, city, rating, note, photos,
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
    note: '',
    photos: [],
  }
}

/** 去掉首尾空白后的最终数据 */
const normalize = (form: ActivityFormData): ActivityFormData => ({
  ...form,
  title: form.title.trim(),
  locationName: form.locationName.trim(),
  address: form.address.trim(),
  note: form.note.trim(),
})

const toPhotoUrls = (items: ImageUploadItem[]) =>
  items.map((p) => p.url).filter((url): url is string => Boolean(url))

const isSameForm = (a: ActivityFormData, b: ActivityFormData) =>
  (Object.keys(a) as (keyof ActivityFormData)[]).every((k) =>
    k === 'photos' ? a.photos.join('\n') === b.photos.join('\n') : a[k] === b[k],
  )

async function uploadPhoto(file: File): Promise<ImageUploadItem> {
  try {
    return { url: await compressImage(file) }
  } catch (err) {
    toast.fail(err instanceof Error ? err.message : '图片处理失败')
    throw err
  }
}

function ActivityForm({ existing, type }: { existing?: Activity; type: ActivityType }) {
  const navigate = useNavigate()
  const isEdit = Boolean(existing)
  const back = useBack(existing ? `/activities/${existing.id}` : '/')
  const addActivity = useActivityStore((s) => s.addActivity)
  const updateActivity = useActivityStore((s) => s.updateActivity)
  const typeCfg = getTypeConfig(type)

  // 初始快照：用于脏检测（只在挂载时计算一次）
  const [initial] = useState(() => toFormData(existing, type))
  const [form, setForm] = useState(initial)
  const [photoItems, setPhotoItems] = useState<ImageUploadItem[]>(() =>
    initial.photos.map((url, i) => ({ url, key: `init-${i}` })),
  )

  const [pickerVisible, setPickerVisible] = useState(false)
  const savingRef = useRef(false)

  const setField = <K extends keyof ActivityFormData>(key: K, value: ActivityFormData[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const current = normalize({ ...form, photos: toPhotoUrls(photoItems) })
  const isDirty = !isSameForm(current, normalize(initial))

  // ── 地点：手动修改名称后，之前搜索得到的坐标不再可信 ──
  const handleLocationInput = (value: string) => {
    setForm((f) =>
      AMAP_CONFIGURED && f.latitude != null
        ? { ...f, locationName: value, latitude: null, longitude: null, province: null, city: null }
        : { ...f, locationName: value },
    )
  }

  // 选中高德 POI → 回填坐标与省市区（地址仅在为空时填充，尊重手动输入）
  const handlePoiSelect = (poi: AmapPoi) => {
    setForm((f) => ({
      ...f,
      latitude: poi.latitude,
      longitude: poi.longitude,
      province: poi.province || null,
      city: poi.city || null,
      address: f.address.trim() ? f.address : poi.address,
    }))
    if (poi.province) {
      const place = poi.province === poi.city ? poi.city : `${poi.province} ${poi.city}`
      toast.success(`已定位：${place}`)
    }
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

    toast.success(existing ? '已更新' : '已记录', 1200)
    if (existing) back()
    else navigate('/', { replace: true })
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
        title={isEdit ? '编辑记录' : '新建记录'}
        onBack={handleBack}
        rightText="保存"
        onClickRight={handleSave}
      />

      <List className="form-list">
        <List.Item
          extra={
            <Tag fill="outline" color={typeCfg.color}>
              {typeCfg.icon} {typeCfg.label}
            </Tag>
          }
        >
          活动类型
        </List.Item>
      </List>

      <List className="form-list form-fields">
        <List.Item prefix="活动名称">
          <Input
            placeholder="如《不眠之夜》沉浸式剧场"
            value={form.title}
            onChange={(v) => setField('title', v)}
            maxLength={50}
            clearable
          />
        </List.Item>

        <List.Item
          prefix="活动时间"
          onClick={() => setPickerVisible(true)}
          className="form-list__time"
        >
          {formatDateTime(form.startTime)}
        </List.Item>

        <LocationSearchField
          value={form.locationName}
          onChange={handleLocationInput}
          onPoiSelect={handlePoiSelect}
        />

        <List.Item prefix="详细地址">
          <Input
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

        <List.Item title="我的感受">
          <TextArea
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
            onChange={setPhotoItems}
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

      <div className="form-bottom">
        <Button color="danger" block shape="rounded" onClick={handleSave}>
          保存记录
        </Button>
      </div>
    </div>
  )
}
