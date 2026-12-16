import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { blobToDataUrl, dataUrlToBlob, externalizePhotos, isStoredPhoto, storedPhotoIds } from './photoRef'

const JPEG = 'data:image/jpeg;base64,AQID' // 字节 1 2 3
const bytes = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())]

describe('照片引用', () => {
  it('区分照片库 id 与内联 URL', () => {
    expect(isStoredPhoto('0b6c4d0e-1a2b-4c3d-8e9f-001122334455')).toBe(true)
    expect(isStoredPhoto(JPEG)).toBe(false)
    expect(isStoredPhoto('https://example.com/a.jpg')).toBe(false)
    expect(storedPhotoIds([makeActivity({ photos: ['p1', JPEG] }), makeActivity({ photos: ['p2'] })])).toEqual([
      'p1',
      'p2',
    ])
  })

  it('解码 base64 与百分号编码的 dataURL', async () => {
    const jpeg = dataUrlToBlob(JPEG)!
    expect(jpeg.type).toBe('image/jpeg')
    expect(await bytes(jpeg)).toEqual([1, 2, 3])

    const svg = dataUrlToBlob(`data:image/svg+xml,${encodeURIComponent('<svg>中</svg>')}`)!
    expect(svg.type).toBe('image/svg+xml')
    expect(await svg.text()).toBe('<svg>中</svg>')

    expect(dataUrlToBlob('not a data url')).toBeNull()
    expect(dataUrlToBlob('data:image/jpeg;base64,!!!')).toBeNull()
  })

  it('Blob 与 dataURL 互相转换不丢数据', async () => {
    const big = new Uint8Array(100_000).map((_, i) => i % 256) // 超过单段长度，验证分段拼接
    const url = await blobToDataUrl(new Blob([big], { type: 'image/jpeg' }))
    expect(url.startsWith('data:image/jpeg;base64,')).toBe(true)
    expect(await bytes(dataUrlToBlob(url)!)).toEqual([...big])
  })

  it('把内联照片转存为照片库记录；示例记录、已转存与无法解析的保持原样', async () => {
    const user = makeActivity({ photos: [JPEG, 'already-id', 'data:broken'] })
    const plain = makeActivity({ photos: ['p1'] })
    const demo = makeActivity({ id: 'mock-x', photos: [JPEG] })

    const { activities, photos } = externalizePhotos([user, plain, demo], 42)

    expect(photos).toHaveLength(1)
    expect(photos[0]).toMatchObject({ thumb: null, createdAt: 42 })
    expect(await bytes(photos[0].blob)).toEqual([1, 2, 3])
    expect(activities[0].photos).toEqual([photos[0].id, 'already-id', 'data:broken'])
    expect(activities[1]).toBe(plain)
    expect(activities[2]).toBe(demo)
  })
})
