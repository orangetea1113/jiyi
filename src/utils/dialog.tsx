import { Dialog } from 'antd-mobile'

/** 危险操作二次确认：确认返回 true，取消或关闭返回 false */
export function confirmDanger(options: {
  title: string
  message?: string
  confirmText?: string
  cancelText?: string
}): Promise<boolean> {
  return Dialog.confirm({
    title: options.title,
    content: options.message,
    confirmText: <span className="dialog-danger-text">{options.confirmText ?? '确定'}</span>,
    cancelText: options.cancelText ?? '取消',
  })
}

/** 删除记录的统一确认框 */
export const confirmDelete = () =>
  confirmDanger({ title: '确定删除？', message: '此操作不可恢复', confirmText: '删除' })
