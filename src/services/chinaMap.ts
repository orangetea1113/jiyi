import { geoArea } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import type { Topology, GeometryCollection } from 'topojson-specification'

/**
 * 中国省级行政区地图数据
 *
 * public/geo/china.topo.json 由 `npm run geo` 从 geo-src/china.json（阿里 DataV GeoJSON）生成：
 * 只去掉多余属性并量化为 TopoJSON（约 60m 精度），体积 ~580KB → ~157KB（gzip ~53KB）。
 *
 * ⚠️ 不要对边界做 mapshaper -simplify：按比例简化会删掉小多边形——南海诸岛、沿海岛屿
 *    以及九段线的部分线段都会丢失（keep-shapes 只保证每个要素保留最大的一块）。
 *    china.topo.test.ts 会校验生成结果与源数据的多边形数量一致。
 * 其中 adcode 为 `100000_JD` 的要素是南海九段线，必须保留。
 */
export type ProvinceFeature = Feature<Polygon | MultiPolygon, { name: string; adcode: number | string }>

const MAP_URL = `${import.meta.env.BASE_URL}geo/china.topo.json`

/** 九段线（无省名，仅作为线条绘制，不参与点击与热力） */
export const isDashLine = (f: ProvinceFeature) => String(f.properties.adcode).endsWith('_JD')

/**
 * 修正多边形环的方向。
 * GeoJSON（RFC 7946）外环为逆时针，而 d3-geo 按球面几何要求外环顺时针；
 * 方向反了的多边形会被当成「地球减去该区域」，面积超过半球。逐个多边形检测并翻转。
 */
function rewindPolygon(rings: Position[][]): Position[][] {
  const area = geoArea({ type: 'Polygon', coordinates: rings })
  return area > 2 * Math.PI ? rings.map((ring) => [...ring].reverse()) : rings
}

export function rewindFeature<F extends Feature<Polygon | MultiPolygon>>(f: F): F {
  const g = f.geometry
  const geometry =
    g.type === 'Polygon'
      ? { ...g, coordinates: rewindPolygon(g.coordinates) }
      : { ...g, coordinates: g.coordinates.map(rewindPolygon) }
  return { ...f, geometry }
}

/** 解析 TopoJSON 并修正环方向 */
export function parseChinaTopology(topology: Topology<{ china: GeometryCollection }>): ProvinceFeature[] {
  const fc = feature(topology, topology.objects.china) as FeatureCollection<
    Polygon | MultiPolygon,
    ProvinceFeature['properties']
  >
  return fc.features.map(rewindFeature)
}

/**
 * 地图数据只需下载并解析一次：模块级缓存 Promise，
 * 失败时清空缓存，下次重试会重新请求。
 */
let cache: Promise<ProvinceFeature[]> | null = null
export function loadChinaMap(): Promise<ProvinceFeature[]> {
  cache ??= fetch(MAP_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    })
    .then(parseChinaTopology)
    .catch((err) => {
      cache = null
      throw err
    })
  return cache
}
