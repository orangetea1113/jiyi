import { deleteMeta, getMeta, setMeta } from '../store/db'
import type { ActivityFormData } from '../types'
import { toActivity } from './backup'

/**
 * 新建记录的草稿
 *
 * 手机上选照片 / 拍照时，浏览器或 PWA 常在后台被系统回收，回来后表单内容全部丢失。
 * 表单有改动时自动保存草稿，下次打开新建页时询问是否恢复；保存成功或确认放弃后清除。
 * 存在 IndexedDB 的 meta 中：照片是 dataURL，放 localStorage 很快会超出 5MB 配额。
 */
const DRAFT_KEY = 'draft:new'

export interface FormDraft {
  data: ActivityFormData
  savedAt: number
}

/** 读取草稿；没有或格式不对（如旧版本结构）时返回 null */
export async function loadDraft(): Promise<FormDraft | null> {
  const raw = (await getMeta(DRAFT_KEY)) as { data?: unknown; savedAt?: unknown } | undefined
  if (!raw || typeof raw.savedAt !== 'number' || typeof raw.data !== 'object' || raw.data === null) {
    return null
  }
  // 复用备份导入的校验与规整：缺失字段回落为默认值
  const activity = toActivity({ ...raw.data, id: 'draft' })
  if (!activity) return null
  const { id: _id, createdAt: _c, updatedAt: _u, ...data } = activity
  return { data, savedAt: raw.savedAt }
}

/** 保存草稿；失败（如存储空间不足）只记日志，不打扰正在填写的用户 */
export async function saveDraft(data: ActivityFormData, now = Date.now()): Promise<void> {
  try {
    await setMeta(DRAFT_KEY, { data, savedAt: now } satisfies FormDraft)
  } catch (err) {
    console.warn('[draft] 保存草稿失败', err)
  }
}

export async function clearDraft(): Promise<void> {
  try {
    await deleteMeta(DRAFT_KEY)
  } catch (err) {
    console.warn('[draft] 清除草稿失败', err)
  }
}
