import { isDemoActivity } from '../data/mockData'
import type { Activity, CustomType, Wish } from '../types'
import { markBackedUp } from '../utils/backupReminder'
import { formatDateForFile } from '../utils/date'
import { toast } from '../utils/toast'
import { inlinePhotos } from './photos'

/**
 * 导出全部自己的记录为 JSON 文件下载（不含示例记录；照片内联为 dataURL，文件自成一体）。
 * 有想去清单或自定义类型时导出为 `{ activities, wishes?, types? }`，否则为记录数组（与旧版本格式一致）。
 * 成功触发下载后记下备份时间（见 utils/backupReminder），返回是否已导出。
 */
export async function exportBackup(
  all: readonly Activity[],
  wishes: readonly Wish[] = [],
  types: readonly CustomType[] = [],
): Promise<boolean> {
  const own = all.filter((a) => !isDemoActivity(a))
  if (own.length === 0 && wishes.length === 0) {
    toast.info('还没有自己的记录可以导出')
    return false
  }
  let activities: Activity[]
  try {
    activities = await inlinePhotos(own)
  } catch (err) {
    console.error('[export] 读取照片失败', err)
    toast.fail('读取照片失败，请重试')
    return false
  }
  const payload =
    wishes.length > 0 || types.length > 0
      ? { activities, ...(wishes.length > 0 && { wishes }), ...(types.length > 0 && { types }) }
      : activities
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ji-yi-export-${formatDateForFile()}.json`
  // Firefox 要求链接在文档中才能触发下载
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 立即 revoke 可能导致部分浏览器下载失败，延后释放
  setTimeout(() => URL.revokeObjectURL(url), 1000)

  markBackedUp()
  toast.success(
    wishes.length > 0 ? `已导出 ${activities.length} 条记录、${wishes.length} 个想去` : `已导出 ${activities.length} 条记录`,
    1500,
  )
  return true
}
