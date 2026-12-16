import { describe, expect, it } from 'vitest'
import { makeActivity } from '../test/factories'
import { setMeta } from '../store/db'
import type { ActivityFormData } from '../types'
import { clearDraft, loadDraft, saveDraft } from './draft'

const formData = (overrides: Partial<ActivityFormData> = {}): ActivityFormData => {
  const { id: _id, createdAt: _c, updatedAt: _u, ...data } = makeActivity({ photos: ['data:image/jpeg;base64,AA'] })
  return { ...data, ...overrides }
}

describe('新建记录草稿', () => {
  it('没有草稿时返回 null', async () => {
    expect(await loadDraft()).toBeNull()
  })

  it('保存后可完整读回，清除后消失', async () => {
    const data = formData({ title: '', note: '写了一半' })
    await saveDraft(data, 123)
    expect(await loadDraft()).toEqual({ data, savedAt: 123 })

    await clearDraft()
    expect(await loadDraft()).toBeNull()
  })

  it('再次保存覆盖旧草稿', async () => {
    await saveDraft(formData({ title: '旧' }), 1)
    await saveDraft(formData({ title: '新' }), 2)
    const draft = await loadDraft()
    expect(draft?.data.title).toBe('新')
    expect(draft?.savedAt).toBe(2)
  })

  it('格式不对的草稿视为没有', async () => {
    await setMeta('draft:new', { data: { title: 1 }, savedAt: 1 })
    expect(await loadDraft()).toBeNull()
    await setMeta('draft:new', 'oops')
    expect(await loadDraft()).toBeNull()
  })

  it('缺失的字段回落为默认值（兼容旧结构）', async () => {
    await setMeta('draft:new', { data: { title: 'x', type: 'performance', startTime: 5 }, savedAt: 1 })
    const draft = await loadDraft()
    expect(draft?.data).toMatchObject({ title: 'x', type: 'performance', photos: [], rating: 0, latitude: null })
    expect(draft?.data).not.toHaveProperty('id')
  })
})
