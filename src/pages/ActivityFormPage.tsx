import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Button,
  Cell,
  DatetimePicker,
  Field,
  Rate,
  Tag,
  Toast,
  Uploader,
  type DateTimePickerInstance,
  type UploaderValueItem,
} from 'react-vant'
import { useActivity, useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, isActivityType } from '../constants/activityTypes'
import { formatDateTime } from '../utils/date'
import { compressImage } from '../utils/image'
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

/** OCR Mock 示例数据（接入真实识别服务后删除） */
const OCR_SAMPLES: Record<ActivityType, { title: string; location: string; address: string }> = {
  exhibition: { title: 'teamLab 无界美术馆', location: 'teamLab 无界', address: '黄浦区蒙自路 818 号' },
  performance: { title: '《歌剧魅影》音乐剧', location: '上海大剧院', address: '黄浦区人民大道 300 号' },
  escape_room: { title: '迷雾古堡密室逃脱', location: '迷雾沉浸式密室', address: '徐汇区天钥桥路 333 号' },
  script_kill: { title: '《年轮》剧本杀', location: '探案馆·旗舰店', address: '黄浦区南京东路 300 号' },
  sightseeing: { title: '外滩夜景漫步', location: '外滩', address: '黄浦区中山东一路' },
  other: { title: DEFAULT_TITLE, location: '', address: '' },
}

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

const toPhotoUrls = (items: UploaderValueItem[]) =>
  items.map((p) => p.url).filter((url): url is string => Boolean(url))

const isSameForm = (a: ActivityFormData, b: ActivityFormData) =>
  (Object.keys(a) as (keyof ActivityFormData)[]).every((k) =>
    k === 'photos' ? a.photos.join('\n') === b.photos.join('\n') : a[k] === b[k],
  )

async function uploadPhoto(file: File): Promise<UploaderValueItem> {
  try {
    return { url: await compressImage(file) }
  } catch (err) {
    Toast.fail(err instanceof Error ? err.message : '图片处理失败')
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
  const [photoItems, setPhotoItems] = useState<UploaderValueItem[]>(() =>
    initial.photos.map((url, i) => ({ url, key: `init-${i}` })),
  )
  const [ocrStatus, setOcrStatus] = useState<'idle' | 'loading' | 'success' | 'fail'>('idle')

  const pickerRef = useRef<DateTimePickerInstance>(null)
  const savingRef = useRef(false)
  const ocrTimerRef = useRef<number | undefined>(undefined)

  useEffect(
    () => () => {
      window.clearTimeout(ocrTimerRef.current)
      Toast.clear()
    },
    [],
  )

  const setField = <K extends keyof ActivityFormData>(key: K, value: ActivityFormData[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const current = normalize({ ...form, photos: toPhotoUrls(photoItems) })
  const isDirty = !isSameForm(current, normalize(initial))

  // ── OCR（Mock：1.5s 后 80% 概率识别成功，只填充空字段） ──
  const handleOCR = () => {
    if (ocrStatus === 'loading') return
    setOcrStatus('loading')
    Toast.loading({ message: '识别中...', duration: 0, forbidClick: true })

    window.clearTimeout(ocrTimerRef.current)
    ocrTimerRef.current = window.setTimeout(() => {
      Toast.clear()
      const success = Math.random() < 0.8
      if (success) {
        const sample = OCR_SAMPLES[type]
        setForm((f) => ({
          ...f,
          title: f.title || sample.title,
          locationName: f.locationName || sample.location,
          address: f.address || sample.address,
        }))
        Toast.success({ message: '识别成功！', duration: 1500 })
      } else {
        Toast.fail({ message: '未能识别到有效信息，请手动填写', duration: 2000 })
      }
      setOcrStatus(success ? 'success' : 'fail')
      ocrTimerRef.current = window.setTimeout(() => setOcrStatus('idle'), 3000)
    }, 1500)
  }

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
      Toast.success({ message: `已定位：${place}`, duration: 1500 })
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

    Toast.success({ message: existing ? '✨ 已更新' : '✨ 已记录', duration: 1200 })
    if (existing) back()
    else navigate('/', { replace: true })
  }

  // 点击空白区域（非输入控件）时收起软键盘
  const handlePageClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.closest('input, textarea, button, .rv-uploader, .rv-picker, .location-search')) return
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  }

  const ocrText = {
    idle: '📷 拍票根 / 海报 自动识别',
    loading: '⏳ 识别中...',
    success: '✅ 识别成功！已填入下方信息',
    fail: '⚠️ 识别失败，请手动填写',
  }[ocrStatus]

  const thisYear = new Date().getFullYear()

  return (
    <div className="page page-form" onClick={handlePageClick}>
      <PageNavBar
        title={isEdit ? '编辑记录' : '新建记录'}
        onBack={handleBack}
        rightText="保存"
        onClickRight={handleSave}
      />

      <div className={`ocr-entry ocr-entry--${ocrStatus}`} onClick={handleOCR}>
        {ocrText}
      </div>

      <Cell title="活动类型" border>
        <Tag plain color={typeCfg.color}>
          {typeCfg.icon} {typeCfg.label}
        </Tag>
      </Cell>

      <div className="form-fields">
        <Field
          title="活动名称"
          placeholder="如《不眠之夜》沉浸式剧场"
          value={form.title}
          onChange={(v) => setField('title', v)}
          maxLength={50}
        />

        <DatetimePicker
          ref={pickerRef}
          type="datetime"
          value={new Date(form.startTime)}
          minDate={new Date(2000, 0, 1)}
          maxDate={new Date(thisYear + 5, 11, 31)}
          onConfirm={(d: Date) => setField('startTime', d.getTime())}
        >
          {(val: Date) => (
            <Field
              title="活动时间"
              placeholder="点击选择时间"
              value={val ? formatDateTime(val.getTime()) : ''}
              readOnly
              isLink
              onClick={() => pickerRef.current?.open()}
            />
          )}
        </DatetimePicker>

        <LocationSearchField
          value={form.locationName}
          onChange={handleLocationInput}
          onPoiSelect={handlePoiSelect}
        />

        <Field
          title="详细地址"
          placeholder="如 黄浦区人民大道 201 号"
          value={form.address}
          onChange={(v) => setField('address', v)}
        />

        {form.latitude != null && form.longitude != null && (
          <div className="location-hint">
            ✅ 已获取定位
            {form.province && ` · ${form.province}${form.city && form.city !== form.province ? ` ${form.city}` : ''}`}
            ，将显示在足迹地图
          </div>
        )}

        <div className="field-row">
          <span className="field-row__label">我的评分</span>
          <Rate
            value={form.rating}
            onChange={(v) => setField('rating', v)}
            size="24"
            color="#ffd21e"
            voidColor="#c8c9cc"
          />
        </div>

        <Field
          title="我的感受"
          type="textarea"
          rows={3}
          placeholder="记录你的真实感受..."
          value={form.note}
          onChange={(v) => setField('note', v)}
          maxLength={NOTE_MAX_LENGTH}
          showWordLimit
        />

        <div className="field-row field-row--col">
          <span className="field-row__label">添加照片</span>
          <div className="photo-upload-area">
            <Uploader
              value={photoItems}
              onChange={setPhotoItems}
              upload={uploadPhoto}
              maxCount={MAX_PHOTOS}
              multiple
              previewSize="72"
            />
          </div>
        </div>
      </div>

      <div className="form-bottom">
        <Button type="danger" block round onClick={handleSave}>
          保存记录
        </Button>
      </div>
    </div>
  )
}
