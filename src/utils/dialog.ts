import { Dialog } from 'react-vant'

/**
 * 危险操作二次确认。
 * react-vant 的 Dialog.confirm 在用户点取消时会 reject，这里统一转成 boolean。
 */
export async function confirmDanger(options: {
  title: string
  message?: string
  confirmText?: string
  cancelText?: string
}): Promise<boolean> {
  try {
    return Boolean(
      await Dialog.confirm({
        title: options.title,
        message: options.message,
        confirmButtonText: options.confirmText ?? '确定',
        cancelButtonText: options.cancelText ?? '取消',
        confirmButtonColor: '#ee0a24',
      }),
    )
  } catch {
    return false
  }
}

/** 删除记录的统一确认框 */
export const confirmDelete = () =>
  confirmDanger({ title: '确定删除？', message: '此操作不可恢复', confirmText: '删除' })
