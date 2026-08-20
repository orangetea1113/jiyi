import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { NavBar, Tabs, Toast } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { formatDate, getTypeConfig } from '../constants/activityTypes'
import type { Activity } from '../types'

/* ------------------------------------------------------------------ */
/*  ECharts 运行时（全部延迟到组件挂载后动态加载，模块顶层零引用）  */
/* ------------------------------------------------------------------ */

interface LocationGroup {
  locationName: string
  address: string
  latitude: number
  longitude: number
  activities: Activity[]
}

const GEO_URL = `${import.meta.env.BASE_URL}geo/china.json`
const MAP_BASE = { areaColor: '#f2f3f5', borderColor: '#d8d9de' }
const POINT_COLOR = '#ee0a24'
const HEAT_COLORS = ['#fcebeb', '#f7c1c1', '#ee0a24']

export default function MapPage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)

  // UI 状态
  const [selected, setSelected] = useState<LocationGroup | null>(null)
  const [mode, setMode] = useState<'glow' | 'heat'>('glow')
  const [geoReady, setGeoReady] = useState(false)
  const [geoError, setGeoError] = useState(false)
  const [status, setStatus] = useState<'loading-lib' | 'loading-geo' | 'ready' | 'error'>('loading-lib')
  const [errMsg, setErrMsg] = useState('')
  const [reloadFlag, setReloadFlag] = useState(0)

  // DOM 引用
  const containerRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chartRef = useRef<any>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const libRef = useRef<any>(null) // 缓存已加载的 echarts 命名空间

  // ── Step 1：动态加载 echarts 库 ──
  useEffect(() => {
    let cancelled = false

    setStatus('loading-lib')
    setErrMsg('')

    Promise.all([
      import('echarts/core'),
      import('echarts/charts'),
      import('echarts/components'),
      import('echarts/renderers'),
    ])
      .then(([coreMod, charts, components, renderers]) => {
        if (cancelled) return
        try {
          coreMod.use([
            charts.MapChart,
            charts.EffectScatterChart,
            components.GeoComponent,
            components.VisualMapComponent,
            components.TooltipComponent,
            renderers.CanvasRenderer,
          ])
          libRef.current = coreMod
          setStatus('loading-geo')
        } catch (e) {
          if (!cancelled) {
            setErrMsg(String(e ?? 'ECharts 注册失败'))
            setStatus('error')
          }
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setErrMsg(String(e?.message ?? 'ECharts 加载失败'))
          setStatus('error')
        }
      })

    return () => { cancelled = true }
  }, [])

  // ── Step 2：加载 GeoJSON 并注册地图 ──
  useEffect(() => {
    if (status !== 'loading-geo') return
    let cancelled = false
    setGeoReady(false)
    setGeoError(false)

    fetch(GEO_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((geoJson) => {
        if (cancelled || !libRef.current) return
        libRef.current.registerMap('china', geoJson)
        setGeoReady(true)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) {
          setGeoError(true)
          setErrMsg('地图数据加载失败')
          setStatus('error')
        }
      })

    return () => { cancelled = true }
  }, [status, reloadFlag])

  // ── 数据计算 ──
  const locationGroups: LocationGroup[] = useMemo(() => {
    const map = new Map<string, LocationGroup>()
    for (const a of activities) {
      if (!a.locationName || a.latitude == null || a.longitude == null) continue
      const group = map.get(a.locationName)
      if (group) {
        group.activities.push(a)
      } else {
        map.set(a.locationName, {
          locationName: a.locationName,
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
    const m = new Map<string, number>()
    for (const a of activities) {
      if (!a.province) continue
      m.set(a.province, (m.get(a.province) ?? 0) + 1)
    }
    return Array.from(m.entries()).map(([name, value]) => ({ name, value }))
  }, [activities])

  const maxProvince = Math.max(1, ...provinceData.map((d) => d.value))
  const cityCount = new Set(
    activities.map((a) => a.city || a.locationName).filter(Boolean),
  ).size
  const hasGeoRecords = locationGroups.length > 0

  // ── Step 3：渲染图表 ──
  useEffect(() => {
    if (status !== 'ready' || !containerRef.current || !libRef.current) return

    const ec = libRef.current
    let inst: any = null
    try {
      inst = chartRef.current ?? ec.init(containerRef.current)
      chartRef.current = inst

      const option =
        mode === 'glow'
          ? {
              tooltip: {
                trigger: 'item',
                formatter: (p: any) =>
                  `${p?.name ?? ''}<br/>打卡 ${p?.value?.[2] ?? 0} 次`,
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
                  data: locationGroups.map((g) => ({
                    name: g.locationName,
                    value: [g.longitude, g.latitude, g.activities.length],
                  })),
                  symbolSize: (val: number[]) => 8 + Math.min(val[2], 10) * 2,
                  rippleEffect: { brushType: 'stroke', scale: 2.6, period: 4 },
                  itemStyle: { color: POINT_COLOR, shadowBlur: 0 },
                  zlevel: 1,
                },
              ],
            }
          : {
              tooltip: {
                trigger: 'item',
                formatter: (p: any) => `${p?.name ?? ''}：${p?.value ?? 0} 次打卡`,
              },
              visualMap: {
                min: 0,
                max: maxProvince,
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
                  data: provinceData,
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

      inst.setOption(option, true)

      inst.off('click')
      inst.on('click', (params: any) => {
        if (params?.seriesType === 'effectScatter') {
          const group = locationGroups.find((g) => g.locationName === params.name)
          if (group) setSelected(group)
        } else if (params?.seriesType === 'map' && params.value != null) {
          Toast(`${params.name} · 共 ${params.value} 次打卡`)
        }
      })

      const onResize = () => inst?.resize()
      window.addEventListener('resize', onResize)
      return () => window.removeEventListener('resize', onResize)
    } catch (e) {
      console.error('[MapPage] 渲染异常:', e)
      setErrMsg(String(e ?? '渲染异常'))
      setStatus('error')
      return () => {}
    }
  }, [status, mode, locationGroups, provinceData, maxProvince])

  // 卸载释放
  useEffect(() => {
    return () => {
      chartRef.current?.dispose()
      chartRef.current = null
    }
  }, [])

  // ── 加载中状态 ──
  if (status === 'loading-lib') {
    return (
      <div className="page page-map">
        <NavBar title="我的足迹" leftText="返回" leftArrow onClickLeft={() => navigate(-1)} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 'calc(100vh - 120px)', color: '#999' }}>
          🗺️ 地图引擎加载中...
        </div>
      </div>
    )
  }

  // ── 错误状态 ──
  if (status === 'error') {
    return (
      <div className="page page-map">
        <NavBar title="我的足迹" leftText="返回" leftArrow onClickLeft={() => navigate(-1)} />
        <div style={{ padding: 24, textAlign: 'center' }}>
          <p style={{ color: '#ee0a24', marginBottom: 12, fontSize: 15 }}>⚠️ {errMsg || '地图加载失败'}</p>
          <button
            style={{ padding: '8px 24px', background: '#ee0a24', color: '#fff', border: 'none', borderRadius: 4, fontSize: 14, cursor: 'pointer' }}
            onClick={() => {
              setErrMsg('')
              setStatus('loading-lib')
              setReloadFlag((n) => n + 1)
            }}
          >
            🔄 重试
          </button>
        </div>
      </div>
    )
  }

  // ── 正常渲染 ──
  return (
    <div className="page page-map">
      <NavBar
        title="我的足迹"
        leftText="返回"
        leftArrow
        onClickLeft={() => navigate(-1)}
        rightText={geoReady ? `${provinceData.length} 省` : undefined}
      />

      {/* 模式切换 */}
      <div className="map-mode-tabs">
        <Tabs active={mode} onChange={(v) => setMode(v as 'glow' | 'heat')} color={POINT_COLOR} lineWidth={28}>
          <Tabs.TabPane title="✨ 光晕足迹" name="glow" />
          <Tabs.TabPane title="🔥 省份热力" name="heat" />
        </Tabs>
      </div>

      {/* 统计摘要 */}
      <div className="map-stats">
        <span>📍 {locationGroups.length} 个地点</span>
        <span>🏙️ {cityCount} 座城市</span>
        <span>🗺️ {provinceData.length} 个省份</span>
      </div>

      {/* ECharts 画布 */}
      <div className="echarts-map-wrap">
        <div ref={containerRef} className="echarts-map" />

        {!geoReady && !geoError && <div className="map-mask">🗺️ 地图数据加载中...</div>}
        {geoError && (
          <div className="map-mask">
            <p>地图数据加载失败</p>
            <button className="map-retry" onClick={() => setReloadFlag((n) => n + 1)}>点击重试</button>
          </div>
        )}

        {geoReady && !hasGeoRecords && (
          <div className="map-empty">
            <span>🗺️</span>
            <p>暂无位置信息的记录</p>
            <p className="map-empty__sub">在新建记录时选择地点即可在地图上点亮足迹</p>
          </div>
        )}

        {geoReady && mode === 'heat' && hasGeoRecords && provinceData.length === 0 && (
          <div className="map-empty">
            <span>🔥</span>
            <p>暂无省份聚合数据</p>
            <p className="map-empty__sub">配置高德 Key 后通过地点搜索添加的记录会自动归属省份</p>
          </div>
        )}
      </div>

      <div className="map-tip">💡 双指/滚轮可缩放拖动地图 · 点击足迹点查看详情</div>

      {/* 底部浮动卡片 */}
      {selected && (
        <div
          className="map-floating-card"
          onClick={() => navigate(`/activities?type=all&location=${encodeURIComponent(selected.locationName)}`)}
        >
          <div className="map-floating-card__title">📍 {selected.locationName}</div>
          <div className="map-floating-card__meta">
            {selected.address && <div>📮 {selected.address}</div>}
            <div>
              共打卡 {selected.activities.length} 次 · 最近：
              {formatDate(Math.max(...selected.activities.map((a) => a.startTime)))}
            </div>
            <div className="map-floating-card__types">
              {Array.from(new Set(selected.activities.map((a) => a.type)))
                .slice(0, 5)
                .map((t) => {
                  const cfg = getTypeConfig(t)
                  return (
                    <span key={t} className="map-floating-card__type" style={{ color: cfg.color, background: cfg.bg }}>
                      {cfg.icon} {cfg.label}
                    </span>
                  )
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
