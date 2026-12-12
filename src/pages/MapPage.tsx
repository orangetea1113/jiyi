import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tabs } from 'antd-mobile'
import * as echarts from 'echarts/core'
import { EffectScatterChart, MapChart } from 'echarts/charts'
import type { EffectScatterSeriesOption, MapSeriesOption } from 'echarts/charts'
import { GeoComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import type {
  GeoComponentOption,
  TooltipComponentOption,
  VisualMapComponentOption,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, PRIMARY_COLOR } from '../constants/activityTypes'
import { formatDate } from '../utils/date'
import { toast } from '../utils/toast'
import { coordKey } from '../utils/location'
import type { Activity } from '../types'
import PageNavBar from '../components/PageNavBar'

// 按需注册：只打包用到的图表与组件（本页本身是懒加载 chunk）
echarts.use([
  MapChart,
  EffectScatterChart,
  GeoComponent,
  VisualMapComponent,
  TooltipComponent,
  CanvasRenderer,
])

type ChartOption = echarts.ComposeOption<
  | MapSeriesOption
  | EffectScatterSeriesOption
  | GeoComponentOption
  | VisualMapComponentOption
  | TooltipComponentOption
>

type MapMode = 'glow' | 'heat'
type GeoState = 'loading' | 'ready' | 'error'

interface LocationGroup {
  key: string
  locationName: string
  /** 归一化坐标键，跳转地点列表时用于精确过滤 */
  coord: string
  address: string
  latitude: number
  longitude: number
  activities: Activity[]
}

const GEO_URL = `${import.meta.env.BASE_URL}geo/china.json`
const MAP_BASE = { areaColor: '#f2f3f5', borderColor: '#d8d9de' }
const HEAT_COLORS = ['#fcebeb', '#f7c1c1', PRIMARY_COLOR]

/**
 * 中国地图 GeoJSON 只需下载并注册一次：模块级缓存 Promise，
 * 失败时清空缓存，下次重试会重新请求。
 */
let chinaMapPromise: Promise<void> | null = null
function loadChinaMap(): Promise<void> {
  chinaMapPromise ??= fetch(GEO_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    })
    .then((geoJson) => {
      echarts.registerMap('china', geoJson)
    })
    .catch((err) => {
      chinaMapPromise = null
      throw err
    })
  return chinaMapPromise
}

function buildOption(mode: MapMode, groups: LocationGroup[], provinces: { name: string; value: number }[]): ChartOption {
  if (mode === 'glow') {
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p) => {
          const { name, value } = p as unknown as { name: string; value: number[] }
          return `${name}<br/>打卡 ${value?.[2] ?? 0} 次`
        },
      },
      geo: {
        map: 'china',
        roam: true,
        zoom: 1.1,
        itemStyle: MAP_BASE,
        emphasis: { disabled: true },
        select: { disabled: true },
      },
      series: [
        {
          type: 'effectScatter',
          coordinateSystem: 'geo',
          data: groups.map((g) => ({
            name: g.locationName,
            value: [g.longitude, g.latitude, g.activities.length],
            groupKey: g.key,
          })),
          symbolSize: (val: number[]) => 8 + Math.min(val[2], 10) * 2,
          rippleEffect: { brushType: 'stroke', scale: 2.6, period: 4 },
          itemStyle: { color: PRIMARY_COLOR },
          zlevel: 1,
        },
      ],
    }
  }

  const max = Math.max(1, ...provinces.map((d) => d.value))
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p) => {
        const { name, value } = p as unknown as { name: string; value: number }
        return `${name}：${Number.isFinite(value) ? value : 0} 次打卡`
      },
    },
    visualMap: {
      min: 0,
      max,
      text: ['多', '少'],
      inRange: { color: HEAT_COLORS },
      left: 12,
      bottom: 16,
      itemWidth: 12,
      itemHeight: 64,
      textStyle: { color: '#969799' },
    },
    series: [
      {
        type: 'map',
        map: 'china',
        roam: true,
        zoom: 1.1,
        data: provinces,
        label: { show: false },
        itemStyle: MAP_BASE,
        emphasis: {
          label: { show: true, color: '#323233' },
          itemStyle: { areaColor: '#f7e5c8' },
        },
        selectedMode: false,
      },
    ],
  }
}

/**
 * 足迹地图（Tab 页）
 * - 光晕足迹：每个地点一个涟漪散点，大小随打卡次数变化，点击查看地点卡片
 * - 省份热力：按省份聚合打卡次数着色
 */
export default function MapPage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)

  const [mode, setMode] = useState<MapMode>('glow')
  const [geoState, setGeoState] = useState<GeoState>('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.EChartsType | null>(null)

  // ── 数据聚合 ──
  const locationGroups = useMemo(() => {
    const map = new Map<string, LocationGroup>()
    for (const a of activities) {
      const coord = coordKey(a)
      if (!a.locationName || coord === null || a.latitude == null || a.longitude == null) continue
      // 同名且坐标相近（约百米内）的记录视为同一地点；同名不同城的连锁店不会被合并
      const key = `${a.locationName}@${coord}`
      const group = map.get(key)
      if (group) {
        group.activities.push(a)
      } else {
        map.set(key, {
          key,
          locationName: a.locationName,
          coord,
          address: a.address,
          latitude: a.latitude,
          longitude: a.longitude,
          activities: [a],
        })
      }
    }
    return Array.from(map.values())
  }, [activities])

  const provinceData = useMemo(() => {
    const counts = new Map<string, number>()
    for (const a of activities) {
      if (a.province) counts.set(a.province, (counts.get(a.province) ?? 0) + 1)
    }
    return Array.from(counts, ([name, value]) => ({ name, value }))
  }, [activities])

  const cityCount = useMemo(
    () => new Set(activities.map((a) => a.city).filter(Boolean)).size,
    [activities],
  )

  const option = useMemo(
    () => buildOption(mode, locationGroups, provinceData),
    [mode, locationGroups, provinceData],
  )

  // 选中地点从最新数据中派生：记录被删除后卡片自动消失/更新
  const selected = locationGroups.find((g) => g.key === selectedKey) ?? null
  const hasGeoRecords = locationGroups.length > 0

  // ── Step 1：加载并注册 GeoJSON ──
  useEffect(() => {
    let cancelled = false
    loadChinaMap().then(
      () => !cancelled && setGeoState('ready'),
      () => !cancelled && setGeoState('error'),
    )
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  // ── Step 2：初始化图表（生命周期与容器绑定，卸载时释放） ──
  useEffect(() => {
    const el = containerRef.current
    if (geoState !== 'ready' || !el) return

    const chart = echarts.init(el)
    chartRef.current = chart

    chart.on('click', (params) => {
      if (params.seriesType === 'effectScatter') {
        const key = (params.data as { groupKey?: string } | undefined)?.groupKey
        if (key) setSelectedKey(key)
      } else if (params.seriesType === 'map' && typeof params.value === 'number') {
        toast.info(`${params.name} · 共 ${params.value} 次打卡`)
      }
    })
    // 点击地图空白处关闭地点卡片
    chart.getZr().on('click', (e) => {
      if (!e.target) setSelectedKey(null)
    })

    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(el)

    return () => {
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
    }
  }, [geoState])

  // ── Step 3：数据或模式变化时更新配置 ──
  useEffect(() => {
    chartRef.current?.setOption(option, true)
  }, [option, geoState])

  const retry = () => {
    setGeoState('loading')
    setReloadKey((n) => n + 1)
  }

  const switchMode = (next: MapMode) => {
    setMode(next)
    setSelectedKey(null)
  }

  return (
    <div className="page page-map">
      <PageNavBar title="我的足迹" />

      <div className="map-mode-tabs">
        <Tabs
          className="view-tabs"
          activeKey={mode}
          onChange={(v) => switchMode(v as MapMode)}
          activeLineMode="fixed"
        >
          <Tabs.Tab title="✨ 光晕足迹" key="glow" />
          <Tabs.Tab title="🔥 省份热力" key="heat" />
        </Tabs>
      </div>

      <div className="map-stats">
        <span>📍 {locationGroups.length} 个地点</span>
        <span>🏙️ {cityCount} 座城市</span>
        <span>🗺️ {provinceData.length} 个省份</span>
      </div>

      <div className="echarts-map-wrap">
        <div ref={containerRef} className="echarts-map" />

        {geoState === 'loading' && <div className="map-mask">🗺️ 地图加载中...</div>}
        {geoState === 'error' && (
          <div className="map-mask">
            <p>地图数据加载失败</p>
            <button className="map-retry" onClick={retry}>
              点击重试
            </button>
          </div>
        )}

        {geoState === 'ready' && !hasGeoRecords && (
          <div className="map-empty">
            <span>🗺️</span>
            <p>暂无位置信息的记录</p>
            <p className="map-empty__sub">新建记录时通过搜索选择地点，即可在地图上点亮足迹</p>
          </div>
        )}

        {geoState === 'ready' && mode === 'heat' && hasGeoRecords && provinceData.length === 0 && (
          <div className="map-empty">
            <span>🔥</span>
            <p>暂无省份聚合数据</p>
            <p className="map-empty__sub">通过地点搜索添加的记录会自动归属省份</p>
          </div>
        )}

        {selected && (
          <div
            className="map-floating-card"
            onClick={() =>
              navigate(
                `/activities?${new URLSearchParams({
                  location: selected.locationName,
                  coord: selected.coord,
                }).toString()}`,
              )
            }
          >
            <button
              className="map-floating-card__close"
              aria-label="关闭"
              onClick={(e) => {
                e.stopPropagation()
                setSelectedKey(null)
              }}
            >
              ×
            </button>
            <div className="map-floating-card__title">📍 {selected.locationName}</div>
            <div className="map-floating-card__meta">
              {selected.address && <div>📮 {selected.address}</div>}
              <div>
                共打卡 {selected.activities.length} 次 · 最近：
                {formatDate(Math.max(...selected.activities.map((a) => a.startTime)))}
              </div>
              <div className="map-floating-card__types">
                {Array.from(new Set(selected.activities.map((a) => a.type))).map((t) => {
                  const cfg = getTypeConfig(t)
                  return (
                    <span
                      key={t}
                      className="map-floating-card__type"
                      style={{ color: cfg.color, background: cfg.bg }}
                    >
                      {cfg.icon} {cfg.label}
                    </span>
                  )
                })}
              </div>
              <div className="map-floating-card__more">查看全部记录 ›</div>
            </div>
          </div>
        )}
      </div>

      <div className="map-tip">💡 双指/滚轮可缩放拖动地图 · 点击足迹点查看详情</div>
    </div>
  )
}
