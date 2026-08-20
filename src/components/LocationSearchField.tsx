import { useEffect, useRef, useState } from 'react'
import { Field, Toast } from 'react-vant'
import { searchPoi, amapConfigured, type AmapPoi } from '../services/amap'

interface Props {
  value: string
  onChange: (v: string) => void
  /** 选中某个搜索建议时回填（含 GCJ-02 坐标与省市区） */
  onPoiSelect?: (poi: AmapPoi) => void
}

/**
 * 地点搜索联想输入框
 *
 * - 已配置高德 Key：输入 ≥2 字符后防抖 350ms 调 POI 搜索，下拉展示建议，
 *   选中后回填 locationName / address / 坐标 / 省市区
 * - 未配置 Key：降级为普通文本输入，不阻塞记录流程
 */
export default function LocationSearchField({ value, onChange, onPoiSelect }: Props) {
  const [suggestions, setSuggestions] = useState<AmapPoi[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const timer = useRef<number | null>(null)
  const configured = amapConfigured()

  // 卸载时清理防抖定时器
  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [])

  const handleInput = (v: string) => {
    onChange(v)
    setOpen(true)
    if (!configured) return

    if (timer.current) window.clearTimeout(timer.current)
    if (v.trim().length < 2) {
      setSuggestions([])
      setLoading(false)
      return
    }

    timer.current = window.setTimeout(async () => {
      try {
        setLoading(true)
        const pois = await searchPoi(v.trim())
        setSuggestions(pois)
      } catch (err) {
        setSuggestions([])
        Toast.fail(err instanceof Error ? err.message : '地点搜索失败，请手动填写')
      } finally {
        setLoading(false)
      }
    }, 350)
  }

  const handleSelect = (poi: AmapPoi) => {
    onChange(poi.name)
    onPoiSelect?.(poi)
    setOpen(false)
    setSuggestions([])
  }

  return (
    <div className="location-search">
      <Field
        title="地点场馆"
        placeholder={configured ? '输入名称搜索，如静安寺' : '如上海博物馆（配置高德Key后可搜索）'}
        value={value}
        onChange={handleInput}
        onFocus={() => setOpen(true)}
        rightIcon={configured ? '🔍' : undefined}
      />
      {configured && open && (loading || suggestions.length > 0) && (
        <div className="location-search__dropdown">
          {loading && (
            <div className="location-search__item location-search__item--hint">
              搜索中...
            </div>
          )}
          {!loading &&
            suggestions.map((poi, i) => (
              <div
                key={`${poi.name}-${i}`}
                className="location-search__item"
                onClick={() => handleSelect(poi)}
              >
                <div className="location-search__name">📍 {poi.name}</div>
                <div className="location-search__addr">
                  {[poi.district, poi.address].filter(Boolean).join(' · ') ||
                    [poi.city, poi.province].filter(Boolean).join(' · ')}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  )
}
