import { useState, useRef, useMemo } from 'react'
import type { MouseEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { NavBar, Field, Cell, Rate, Toast, Dialog, Button, Uploader, Tag } from 'react-vant'
import { DatetimePicker } from 'react-vant'
import type { DateTimePickerInstance } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, formatDateTime } from '../constants/activityTypes'
import LocationSearchField from '../components/LocationSearchField'
import type { AmapPoi } from '../services/amap'
import type { ActivityType, ActivityFormData } from '../types'

/**
 * 新建/编辑记录表单页（04 文档页面 2）
 *
 * 功能：
 * - NavBar：返回（脏数据检测） + 保存
 * - OCR 拍票根按钮（Mock：模拟识别成功，自动填入示例数据）
 * - 活动名称（文本输入）
 * - 活动时间（DatetimePicker 弹窗选择）
 * - 地点场馆、详细地址（文本输入）
 * - 我的评分（Rate 星星组件）
 * - 我的感受（多行文本框）
 * - 添加照片（Uploader 组件，最多 9 张）
 * - 保存 → 写入 store → Toast「✨ 已记录」→ 返回首页
 */
export default function ActivityFormPage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const isEdit = Boolean(id)

  const addActivity = useActivityStore((s) => s.addActivity)
  const updateActivity = useActivityStore((s) => s.updateActivity)
  const existing = useActivityStore((s) => (id ? s.activities.find((a) => a.id === id) : undefined))

  // 初始化类型：编辑模式从已有记录读取，新建模式从 URL 参数读取
  const initialType: ActivityType = useMemo(() => {
    if (isEdit && existing) return existing.type
    const param = searchParams.get('type') as ActivityType
    return param || 'other'
  }, [isEdit, existing, searchParams])

  const typeCfg = getTypeConfig(initialType)

  // 表单状态
  const [title, setTitle] = useState(existing?.title ?? '')
  const [startTime, setStartTime] = useState<Date>(
    existing ? new Date(existing.startTime) : new Date(),
  )
  const [locationName, setLocationName] = useState(existing?.locationName ?? '')
  const [address, setAddress] = useState(existing?.address ?? '')
  const [latitude, setLatitude] = useState<number | null>(existing?.latitude ?? null)
  const [longitude, setLongitude] = useState<number | null>(existing?.longitude ?? null)
  const [province, setProvince] = useState(existing?.province ?? null)
  const [city, setCity] = useState(existing?.city ?? null)
  const [rating, setRating] = useState(existing?.rating ?? 0)
  const [note, setNote] = useState(existing?.note ?? '')
  const [photos, setPhotos] = useState<{ url?: string; file?: File; key?: string | number }[]>(
    existing?.photos.map((p, i) => ({ url: p, key: i })) ?? [],
  )

  // OCR 状态
  const [ocrStatus, setOcrStatus] = useState<'idle' | 'loading' | 'success' | 'fail'>('idle')

  // 脏标记（是否有任何输入）
  const isDirty = useMemo(() => {
    return (
      title.trim() !== (existing?.title ?? '') ||
      locationName.trim() !== (existing?.locationName ?? '') ||
      address.trim() !== (existing?.address ?? '') ||
      rating !== (existing?.rating ?? 0) ||
      note.trim() !== (existing?.note ?? '') ||
      photos.length > 0 ||
      startTime.getTime() !== (existing ? existing.startTime : Date.now())
    )
  }, [title, locationName, address, rating, note, photos, startTime, existing])

  // OCR 模拟
  const handleOCR = async () => {
    setOcrStatus('loading')
    Toast.loading({ message: '识别中...', duration: 0, forbidClick: true })
    await new Promise((r) => setTimeout(r, 1500))
    Toast.clear()

    // 模拟 80% 成功率
    if (Math.random() < 0.8) {
      setOcrStatus('success')
      // 自动填入示例数据
      const samples: Record<ActivityType, { title: string; location: string; address: string }> = {
        exhibition: { title: 'teamLab 无界美术馆', location: 'teamLab 无界', address: '黄浦区蒙自路 818 号' },
        performance: { title: '《歌剧魅影》音乐剧', location: '上海大剧院', address: '黄浦区人民大道 300 号' },
        escape_room: { title: '迷雾古堡密室逃脱', location: '迷雾沉浸式密室', address: '徐汇区天钥桥路 333 号' },
        script_kill: { title: '《年轮》剧本杀', location: '探案馆·旗舰店', address: '黄浦区南京东路 300 号' },
        sightseeing: { title: '外滩夜景漫步', location: '外滩', address: '黄浦区中山东一路' },
        other: { title: '未命名活动', location: '', address: '' },
      }
      const sample = samples[initialType]
      if (!title) setTitle(sample.title)
      if (!locationName) setLocationName(sample.location)
      if (!address) setAddress(sample.address)
      Toast.success({ message: '识别成功！', duration: 1500 })
      // 3秒后重置状态
      setTimeout(() => setOcrStatus('idle'), 3000)
    } else {
      setOcrStatus('fail')
      Toast.fail({ message: '未能识别到有效信息，请手动填写', duration: 2000 })
      setTimeout(() => setOcrStatus('idle'), 3000)
    }
  }

  // 选中高德 POI 搜索建议 → 回填坐标与省市区（地址仅在为空时填充，尊重手动输入）
  const handlePoiSelect = (poi: AmapPoi) => {
    setLatitude(poi.latitude)
    setLongitude(poi.longitude)
    setProvince(poi.province || null)
    setCity(poi.city || null)
    if (!address.trim() && poi.address) setAddress(poi.address)
    if (poi.province) {
      Toast.success({
        message: `已定位：${poi.province === poi.city ? poi.city : `${poi.province} ${poi.city}`}`,
        duration: 1500,
      })
    }
  }

  // 返回（脏数据检测）
  const handleBack = async () => {
    if (isDirty) {
      try {
        const confirmed = await Dialog.confirm({
          title: '提示',
          message: '确定放弃本次记录？',
          confirmButtonText: '放弃',
          cancelButtonText: '继续编辑',
          confirmButtonColor: '#ee0a24',
        })
        if (confirmed) navigate(-1)
      } catch {
        // 取消
      }
    } else {
      navigate(-1)
    }
  }

  // 保存
  const handleSave = () => {
    const finalTitle = title.trim() || '未命名活动'
    const data: ActivityFormData = {
      title: finalTitle,
      type: initialType,
      startTime: startTime.getTime(),
      locationName: locationName.trim(),
      address: address.trim(),
      latitude,
      longitude,
      province,
      city,
      rating,
      note: note.trim(),
      photos: photos.map((p) => p.url || '').filter(Boolean),
    }

    if (isEdit && id) {
      updateActivity(id, data)
      Toast.success({ message: '✨ 已更新', duration: 1200 })
    } else {
      addActivity(data)
      Toast.success({ message: '✨ 已记录', duration: 1200 })
    }

    // 返回首页
    setTimeout(() => navigate('/', { replace: true }), 300)
  }

  const pickerRef = useRef<DateTimePickerInstance>(null)

  // G4 键盘管理：点击空白区域（非输入框/非选择器弹窗）时收起键盘
  const handlePageClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.closest('input, textarea, button, .rv-uploader, .rv-picker')) return
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  }

  return (
    <div className="page page-form" onClick={handlePageClick}>
      <NavBar
        title={isEdit ? '编辑记录' : '新建记录'}
        leftText="返回"
        leftArrow
        onClickLeft={handleBack}
        rightText="保存"
        onClickRight={handleSave}
      />

      {/* OCR 拍票根入口 */}
      <div
        className={`ocr-entry ${ocrStatus === 'success' ? 'ocr-entry--success' : ''} ${ocrStatus === 'loading' ? 'ocr-entry--loading' : ''}`}
        onClick={handleOCR}
      >
        {ocrStatus === 'loading' && '⏳ 识别中...'}
        {ocrStatus === 'success' && '✅ 识别成功！已填入下方信息'}
        {ocrStatus === 'fail' && '⚠️ 识别失败，请手动填写'}
        {ocrStatus === 'idle' && '📷 拍票根 / 海报 自动识别'}
      </div>

      {/* 活动类型（只读标签） */}
      <Cell title="活动类型" border>
        <Tag plain color={typeCfg.color}>
          {typeCfg.icon} {typeCfg.label}
        </Tag>
      </Cell>

      {/* 表单字段 */}
      <div className="form-fields">
        <Field
          title="活动名称"
          placeholder="如《不眠之夜》沉浸式剧场"
          value={title}
          onChange={setTitle}
        />

        {/* 活动时间 — DatetimePicker 弹窗 */}
        <DatetimePicker
          ref={pickerRef}
          type="datetime"
          value={startTime}
          minDate={new Date(2020, 0, 1)}
          maxDate={new Date(2030, 11, 31)}
          onConfirm={(d: Date) => setStartTime(d)}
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

        {/* 地点场馆 — 已配置高德 Key 时支持搜索联想，选中回填坐标/省市区 */}
        <LocationSearchField
          value={locationName}
          onChange={setLocationName}
          onPoiSelect={handlePoiSelect}
        />

        <Field
          title="详细地址"
          placeholder="用于地图定位"
          value={address}
          onChange={setAddress}
        />

        {/* 定位信息回显（有坐标时展示，让用户知道足迹地图会用到） */}
        {latitude != null && longitude != null && (
          <div className="location-hint">
            ✅ 已获取定位{province ? ` · ${province}${city && city !== province ? ` ${city}` : ''}` : ''}
            ，将显示在足迹地图
          </div>
        )}

        {/* 评分 */}
        <div className="field-row">
          <span className="field-row__label">我的评分</span>
          <Rate
            value={rating}
            onChange={setRating}
            size="24"
            color="#ffd21e"
            voidColor="#c8c9cc"
          />
        </div>

        {/* 感受 */}
        <Field
          title="我的感受"
          type="textarea"
          rows={3}
          placeholder="记录你的真实感受..."
          value={note}
          onChange={setNote}
          maxLength={500}
          showWordLimit
        />

        {/* 照片上传 */}
        <div className="field-row field-row--col">
          <span className="field-row__label">添加照片</span>
          <div className="photo-upload-area">
            <Uploader
              value={photos}
              maxCount={9}
              multiple
              previewSize="72"
              onChange={setPhotos}
            />
          </div>
        </div>
      </div>

      {/* 底部保存按钮 */}
      <div className="form-bottom">
        <Button type="danger" block round onClick={handleSave}>
          保存记录
        </Button>
      </div>
    </div>
  )
}
