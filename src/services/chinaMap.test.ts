import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { geoArea } from 'd3-geo'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { isDashLine, parseChinaTopology, rewindFeature } from './chinaMap'

const readJson = (p: string) => JSON.parse(readFileSync(resolve(process.cwd(), p), 'utf-8'))

const source: FeatureCollection<Polygon | MultiPolygon> = readJson('geo-src/china.json')
const features = parseChinaTopology(readJson('public/geo/china.topo.json'))

const polygonCount = (f: Feature<Polygon | MultiPolygon>) =>
  f.geometry.type === 'Polygon' ? 1 : f.geometry.coordinates.length

describe('china.topo.json（npm run geo 生成）', () => {
  it('包含 34 个省级行政区和南海九段线', () => {
    expect(features).toHaveLength(35)
    expect(features.filter((f) => !isDashLine(f))).toHaveLength(34)
    expect(features.filter(isDashLine)).toHaveLength(1)
  })

  it('每个要素的多边形数量与源数据一致（岛屿、九段线不能在生成时丢失）', () => {
    for (const src of source.features) {
      const adcode = String(src.properties?.adcode)
      const out = features.find((f) => String(f.properties.adcode) === adcode)
      expect(out, adcode).toBeDefined()
      expect(polygonCount(out!), `${src.properties?.name || adcode}`).toBe(polygonCount(src))
    }
  })

  it('环方向已修正：每个多边形面积都小于半球', () => {
    for (const f of features) {
      const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
      for (const rings of polygons) {
        expect(geoArea({ type: 'Polygon', coordinates: rings })).toBeLessThan(2 * Math.PI)
      }
    }
  })
})

describe('rewindFeature', () => {
  // 一个 1°×1° 的小方块
  const ccw = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
  ]
  const cw = [...ccw].reverse()
  const square = (ring: number[][]): Feature<Polygon> => ({
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  })

  it('翻转方向错误（被当成「地球减去该区域」）的多边形', () => {
    const inverted = geoArea(square(cw)) > 2 * Math.PI ? square(cw) : square(ccw)
    const fixed = rewindFeature(inverted)
    expect(geoArea(fixed)).toBeLessThan(0.01)
  })

  it('方向正确的多边形保持不变', () => {
    const correct = geoArea(square(cw)) < 2 * Math.PI ? square(cw) : square(ccw)
    expect(rewindFeature(correct).geometry.coordinates).toEqual(correct.geometry.coordinates)
  })
})
