/**
 * 可撤销操作的提示（底部「已删除 · 撤销」提示条的状态，界面见 components/UndoBar）
 *
 * 同一时间只有一条：出现新的提示时，上一条立即视为过期（执行其 onExpire）。
 * 提示显示 UNDO_DURATION 后自动过期；点「撤销」则执行 onUndo。两者只会执行其一。
 */
export const UNDO_DURATION = 5000

export interface UndoItem {
  id: number
  message: string
}

interface Entry extends UndoItem {
  onUndo: () => void
  onExpire: () => void
}

let current: Entry | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((l) => l())

function finish(action: 'undo' | 'expire') {
  const entry = current
  if (!entry) return
  current = null
  clearTimeout(timer)
  emit()
  if (action === 'undo') entry.onUndo()
  else entry.onExpire()
}

export function showUndo(
  message: string,
  { onUndo, onExpire = () => {} }: { onUndo: () => void; onExpire?: () => void },
) {
  finish('expire')
  current = { id: ++seq, message, onUndo, onExpire }
  timer = setTimeout(() => finish('expire'), UNDO_DURATION)
  emit()
}

/** 点击「撤销」 */
export const undo = () => finish('undo')

/** 当前提示（供 useSyncExternalStore 读取） */
export const getUndo = (): UndoItem | null => current

export function subscribeUndo(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
