import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tabs } from 'antd-mobile'
import { useActivityStore } from '../store/useActivityStore'
import { getTypeConfig, typeInkStyle } from '../constants/activityTypes'
import { formatDate } from '../utils/date'
import { toast } from '../utils/toast'
import { countByProvince, countCities, groupByLocation } from '../utils/footprint'
import { loadChinaMap, type ProvinceFeature } from '../services/chinaMap'
import FootprintMap, { type MapMode } from '../components/FootprintMap'
import PageNavBar from '../components/PageNavBar'

type GeoState =
  | { status: 'loading' }
  | { status: 'ready'; features: ProvinceFeature[] }
  | { status: 'error' }

/**
 * 足迹地图（Tab 页）
 * - 光晕足迹：每个地点一个涟漪圆点，大小随打卡次数变化，点击查看地点卡片
 * - 省份热力：按省份聚合打卡次数着色，点击省份查看次数
 */
export default function MapPage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)

  const [mode, setMode] = useState<MapMode>('glow')
  const [geo, setGeo] = useState<GeoState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  // ── 数据聚合 ──
  const locationGroups = useMemo(() => groupByLocation(activities), [activities])
  const provinceCounts = useMemo(() => countByProvince(activities), [activities])
  const cityCount = useMemo(() => countCities(activities), [activities])

  // 选中地点从最新数据中派生：记录被删除后卡片自动消失/更新
  const selected = locationGroups.find((g) => g.key === selectedKey) ?? null
  const hasGeoRecords = locationGroups.length > 0

  // ── 加载地图数据（模块级缓存，只下载一次） ──
  useEffect(() => {
    let cancelled = false
    loadChinaMap().then(
      (features) => !cancelled && setGeo({ status: 'ready', features }),
      () => !cancelled && setGeo({ status: 'error' }),
    )
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const retry = () => {
    setGeo({ status: 'loading' })
    setReloadKey((n) => n + 1)
  }

  const openSelected = () => {
    if (!selected) return
    navigate(
      `/activities?${new URLSearchParams({ location: selected.locationName, coord: selected.coord }).toString()}`,
    )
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
        <span>🗺️ {provinceCounts.size} 个省份</span>
      </div>

      <div className="map-wrap">
        {geo.status === 'ready' && (
          <FootprintMap
            features={geo.features}
            mode={mode}
            groups={locationGroups}
            provinceCounts={provinceCounts}
            selectedKey={selectedKey}
            onSelectGroup={setSelectedKey}
            onProvinceClick={(name, count) => toast.info(`${name} · 共 ${count} 次打卡`)}
          />
        )}

        {geo.status === 'loading' && <div className="map-mask">🗺️ 地图加载中...</div>}
        {geo.status === 'error' && (
          <div className="map-mask">
            <p>地图数据加载失败</p>
            <button className="map-retry" onClick={retry}>
              点击重试
            </button>
          </div>
        )}

        {geo.status === 'ready' && !hasGeoRecords && (
          <div className="map-empty">
            <span>🗺️</span>
            <p>暂无位置信息的记录</p>
            <p className="map-empty__sub">新建记录时通过搜索选择地点，即可在地图上点亮足迹</p>
          </div>
        )}

        {geo.status === 'ready' && mode === 'heat' && hasGeoRecords && provinceCounts.size === 0 && (
          <div className="map-empty">
            <span>🔥</span>
            <p>暂无省份聚合数据</p>
            <p className="map-empty__sub">通过地点搜索添加的记录会自动归属省份</p>
          </div>
        )}

        {selected && (
          // 整张卡片可点；键盘与读屏用底部的「查看全部记录」按钮（卡片里还有关闭按钮，不能整体做成按钮）
          <div className="map-floating-card" role="group" aria-label={selected.locationName} onClick={openSelected}>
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
                      className="map-floating-card__type type-ink"
                      style={{ ...typeInkStyle(cfg.color, cfg.bg), background: cfg.bg }}
                    >
                      {cfg.icon} {cfg.label}
                    </span>
                  )
                })}
              </div>
              <button
                type="button"
                className="map-floating-card__more"
                onClick={(e) => {
                  e.stopPropagation()
                  openSelected()
                }}
              >
                查看全部记录 ›
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="map-tip">💡 双指/滚轮可缩放拖动地图 · 点击足迹点查看详情</div>
    </div>
  )
}
