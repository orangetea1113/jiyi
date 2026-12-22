import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { geoMercator, geoPath } from 'd3-geo'
import { select } from 'd3-selection'
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom'
import { isDashLine, type ProvinceFeature } from '../services/chinaMap'
import { heatColor, pointRadius, type LocationGroup } from '../utils/footprint'
import { useTheme } from '../hooks/useTheme'

export type MapMode = 'glow' | 'heat'

interface FootprintMapProps {
  features: ProvinceFeature[]
  mode: MapMode
  groups: LocationGroup[]
  provinceCounts: Map<string, number>
  selectedKey: string | null
  onSelectGroup: (key: string | null) => void
  onProvinceClick: (name: string, count: number) => void
}

const PADDING = 12
const MAX_ZOOM = 8

/**
 * 足迹地图（d3-geo + SVG）
 *
 * - 省界随缩放变换（描边不随缩放变粗）；地点圆点画在独立图层，按变换后的屏幕坐标定位，大小不随缩放变化
 * - d3-zoom 处理拖动 / 滚轮 / 双指缩放 / 双击放大；拖动后的 click 会被 d3-zoom 吞掉，不会误触选中
 * - 光晕模式：点击地点选中，点击空白取消；热力模式：点击省份高亮并回调
 */
export default function FootprintMap({
  features,
  mode,
  groups,
  provinceCounts,
  selectedKey,
  onSelectGroup,
  onProvinceClick,
}: FootprintMapProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const theme = useTheme().resolved
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity)
  const [activeProvince, setActiveProvince] = useState<string | null>(null)

  // 跟随容器尺寸
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 投影：让整幅地图（含南海九段线）适配容器
  const { path, projection } = useMemo(() => {
    if (!size) return { path: null, projection: null }
    const proj = geoMercator().fitExtent(
      [
        [PADDING, PADDING],
        [size.width - PADDING, size.height - PADDING],
      ],
      { type: 'FeatureCollection', features },
    )
    return { path: geoPath(proj), projection: proj }
  }, [features, size])

  // 省界路径只在投影变化时计算
  const shapes = useMemo(
    () =>
      path
        ? features.map((f) => ({
            name: f.properties.name,
            dashLine: isDashLine(f),
            d: path(f) ?? '',
          }))
        : [],
    [features, path],
  )

  // 缩放手势：尺寸变化时重建（平移范围依赖尺寸），并回到初始视图
  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl || !size) return
    const svg = select(svgEl)
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, MAX_ZOOM])
      .translateExtent([
        [0, 0],
        [size.width, size.height],
      ])
      .on('zoom', (e: { transform: ZoomTransform }) => setTransform(e.transform))
    svg.call(behavior).call(behavior.transform, zoomIdentity)
    zoomRef.current = behavior
    return () => {
      svg.on('.zoom', null)
    }
  }, [size])

  const resetZoom = () => {
    if (svgRef.current && zoomRef.current) {
      select(svgRef.current).call(zoomRef.current.transform, zoomIdentity)
    }
  }

  const max = Math.max(1, ...provinceCounts.values())

  const handleBackgroundClick = () => {
    if (mode === 'glow') onSelectGroup(null)
    else setActiveProvince(null)
  }

  const selectProvince = (name: string) => {
    setActiveProvince(name)
    onProvinceClick(name, provinceCounts.get(name) ?? 0)
  }

  const handleProvinceClick = (e: MouseEvent, name: string) => {
    if (mode !== 'heat' || !name) return
    e.stopPropagation()
    selectProvince(name)
  }

  return (
    <div ref={wrapRef} className="footprint-map">
      {size && projection && (
        <svg
          ref={svgRef}
          className={`footprint-map__svg footprint-map__svg--${mode}`}
          width={size.width}
          height={size.height}
          role="group"
          aria-label={mode === 'glow' ? '足迹地图：按地点显示打卡' : '足迹地图：按省份显示打卡热度'}
          onClick={handleBackgroundClick}
        >
          <g transform={transform.toString()}>
            {shapes.map((s, i) =>
              s.dashLine ? (
                <path key={i} d={s.d} className="footprint-map__dashline" />
              ) : (
                <path
                  key={i}
                  d={s.d}
                  {...(mode === 'heat' &&
                    (provinceCounts.get(s.name) ?? 0) > 0 && {
                      role: 'button',
                      tabIndex: 0,
                      'aria-label': `${s.name}：${provinceCounts.get(s.name)} 次打卡`,
                      onKeyDown: (e: KeyboardEvent) => onActivateKey(e, () => selectProvince(s.name)),
                    })}
                  className={`footprint-map__province${activeProvince === s.name && mode === 'heat' ? ' is-active' : ''}`}
                  style={
                    mode === 'heat'
                      ? { fill: heatColor(provinceCounts.get(s.name) ?? 0, max, theme) ?? undefined }
                      : undefined
                  }
                  onClick={(e) => handleProvinceClick(e, s.name)}
                >
                  {mode === 'heat' && <title>{`${s.name}：${provinceCounts.get(s.name) ?? 0} 次打卡`}</title>}
                </path>
              ),
            )}
          </g>

          {mode === 'glow' &&
            groups.map((g) => {
              const p = projection([g.longitude, g.latitude])
              if (!p) return null
              const [x, y] = transform.apply(p)
              const r = pointRadius(g.activities.length)
              return (
                <g
                  key={g.key}
                  className={`footprint-map__point${g.key === selectedKey ? ' is-selected' : ''}`}
                  transform={`translate(${x},${y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${g.locationName}：打卡 ${g.activities.length} 次`}
                  aria-pressed={g.key === selectedKey}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectGroup(g.key)
                  }}
                  onKeyDown={(e) => onActivateKey(e, () => onSelectGroup(g.key))}
                >
                  <title>{`${g.locationName}：打卡 ${g.activities.length} 次`}</title>
                  <circle className="footprint-map__ripple" r={r} />
                  <circle className="footprint-map__ripple footprint-map__ripple--late" r={r} />
                  {/* 透明的大圆扩大点击区域，方便手指点中 */}
                  <circle className="footprint-map__hit" r={Math.max(r, 14)} />
                  <circle className="footprint-map__dot" r={r} />
                </g>
              )
            })}
        </svg>
      )}

      {mode === 'heat' && (
        <div className="footprint-map__legend" aria-hidden>
          <span>少</span>
          <span className="footprint-map__legend-bar" />
          <span>多（{max} 次）</span>
        </div>
      )}

      {transform.k > 1.01 && (
        <button type="button" className="footprint-map__reset" onClick={resetZoom}>
          复位
        </button>
      )}
    </div>
  )
}

/** 回车 / 空格激活（键盘操作地图上的点和省份） */
function onActivateKey(e: KeyboardEvent, activate: () => void) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  e.stopPropagation()
  activate()
}
