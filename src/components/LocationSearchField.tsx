import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Input, List, type InputRef } from 'antd-mobile'
import { useNativeAttrs } from '../hooks/useNativeAttrs'
import { searchPoi, AMAP_CONFIGURED, type AmapPoi } from '../services/amap'

interface Props {
  value: string
  onChange: (v: string) => void
  /** 选中某个搜索建议时回填（含 GCJ-02 坐标与省市区） */
  onPoiSelect?: (poi: AmapPoi) => void
}

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; pois: AmapPoi[] }
  | { status: 'error'; message: string }

const DEBOUNCE_MS = 350
const MIN_KEYWORD_LENGTH = 2

/**
 * 地点搜索联想输入框
 *
 * - 已配置高德 Key：输入 ≥2 字符后防抖调 POI 搜索，下拉展示建议，
 *   选中后回填 locationName / address / 坐标 / 省市区
 * - 未配置 Key：降级为普通文本输入，不阻塞记录流程
 * - 新请求会取消旧请求，避免慢响应覆盖新结果
 * - 按 ARIA combobox 模式实现：上下键选择建议、回车选中、Esc 收起，读屏会读出当前建议
 */
export default function LocationSearchField({ value, onChange, onPoiSelect }: Props) {
  const [search, setSearch] = useState<SearchState>({ status: 'idle' })
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const inputRef = useRef<InputRef>(null)
  const listId = useId()
  const timerRef = useRef<number | undefined>(undefined)
  const abortRef = useRef<AbortController | null>(null)

  const cancelPending = () => {
    window.clearTimeout(timerRef.current)
    abortRef.current?.abort()
    abortRef.current = null
  }

  // 卸载时取消定时器与进行中的请求
  useEffect(() => cancelPending, [])

  const handleInput = (v: string) => {
    onChange(v)
    if (!AMAP_CONFIGURED) return

    cancelPending()
    const keyword = v.trim()
    if (keyword.length < MIN_KEYWORD_LENGTH) {
      setSearch({ status: 'idle' })
      return
    }

    setOpen(true)
    setActiveIndex(-1)
    setSearch({ status: 'loading' })
    timerRef.current = window.setTimeout(async () => {
      const controller = new AbortController()
      abortRef.current = controller
      try {
        const pois = await searchPoi(keyword, { signal: controller.signal })
        if (!controller.signal.aborted) setSearch({ status: 'done', pois })
      } catch (err) {
        if (controller.signal.aborted) return
        setSearch({
          status: 'error',
          message: err instanceof Error ? err.message : '地点搜索失败',
        })
      }
    }, DEBOUNCE_MS)
  }

  const handleSelect = (poi: AmapPoi) => {
    cancelPending()
    onChange(poi.name)
    onPoiSelect?.(poi)
    setOpen(false)
    setActiveIndex(-1)
    setSearch({ status: 'idle' })
  }

  const showDropdown = AMAP_CONFIGURED && open && search.status !== 'idle'
  const pois = showDropdown && search.status === 'done' ? search.pois : []
  const optionId = (i: number) => `${listId}-${i}`

  useNativeAttrs(inputRef, {
    role: AMAP_CONFIGURED ? 'combobox' : undefined,
    'aria-autocomplete': AMAP_CONFIGURED ? 'list' : undefined,
    'aria-expanded': AMAP_CONFIGURED ? String(pois.length > 0) : undefined,
    'aria-controls': pois.length > 0 ? listId : undefined,
    'aria-activedescendant': activeIndex >= 0 && activeIndex < pois.length ? optionId(activeIndex) : undefined,
  })

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && showDropdown) {
      e.preventDefault()
      setOpen(false)
      setActiveIndex(-1)
      return
    }
    if (pois.length === 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((i) => (i + step + pois.length) % pois.length)
    } else if (e.key === 'Enter' && activeIndex >= 0 && activeIndex < pois.length) {
      e.preventDefault()
      handleSelect(pois[activeIndex])
    }
  }

  return (
    <div className="location-search">
      <List.Item prefix="地点场馆" extra={AMAP_CONFIGURED ? '🔍' : undefined}>
        <Input
          ref={inputRef}
          aria-label="地点场馆"
          onKeyDown={handleKeyDown}
          placeholder={AMAP_CONFIGURED ? '输入名称搜索，如静安寺' : '如上海博物馆'}
          value={value}
          onChange={handleInput}
          onFocus={() => setOpen(true)}
          // 延迟关闭，保证点击建议项的 click 先触发
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          clearable
        />
      </List.Item>
      {showDropdown && (
        // 按下时阻止默认行为，避免输入框先失焦导致下拉提前消失
        <div className="location-search__dropdown" onMouseDown={(e) => e.preventDefault()}>
          {search.status === 'loading' && <Hint>搜索中...</Hint>}
          {search.status === 'error' && <Hint>{search.message}，可直接手动填写</Hint>}
          {search.status === 'done' && search.pois.length === 0 && (
            <Hint>没有找到相关地点，可直接手动填写</Hint>
          )}
          {pois.length > 0 && (
            <div id={listId} role="listbox" aria-label="地点建议">
              {pois.map((poi, i) => (
                <div
                  key={`${poi.name}-${poi.longitude}-${poi.latitude}`}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === activeIndex}
                  className={`location-search__item${i === activeIndex ? ' is-active' : ''}`}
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
      )}
    </div>
  )
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="location-search__item location-search__item--hint" role="status">
      {children}
    </div>
  )
}
