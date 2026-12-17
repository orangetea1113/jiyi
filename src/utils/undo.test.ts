import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getUndo, showUndo, subscribeUndo, undo, UNDO_DURATION } from './undo'

describe('撤销提示', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    undo() // 清掉残留的提示，避免影响下一个测试
    vi.useRealTimers()
  })

  it('点撤销执行 onUndo，不再执行 onExpire', () => {
    const onUndo = vi.fn()
    const onExpire = vi.fn()
    showUndo('已删除「A」', { onUndo, onExpire })
    expect(getUndo()?.message).toBe('已删除「A」')

    undo()
    expect(onUndo).toHaveBeenCalledOnce()
    expect(getUndo()).toBeNull()
    vi.advanceTimersByTime(UNDO_DURATION)
    expect(onExpire).not.toHaveBeenCalled()
  })

  it('到时自动过期执行 onExpire，之后撤销无效', () => {
    const onUndo = vi.fn()
    const onExpire = vi.fn()
    showUndo('已删除「A」', { onUndo, onExpire })

    vi.advanceTimersByTime(UNDO_DURATION - 1)
    expect(onExpire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onExpire).toHaveBeenCalledOnce()
    expect(getUndo()).toBeNull()

    undo()
    expect(onUndo).not.toHaveBeenCalled()
  })

  it('新提示出现时上一条立即过期，并重新计时', () => {
    const first = { onUndo: vi.fn(), onExpire: vi.fn() }
    const second = { onUndo: vi.fn(), onExpire: vi.fn() }
    showUndo('A', first)
    vi.advanceTimersByTime(UNDO_DURATION - 100)
    showUndo('B', second)

    expect(first.onExpire).toHaveBeenCalledOnce()
    expect(getUndo()?.message).toBe('B')
    vi.advanceTimersByTime(200)
    expect(second.onExpire).not.toHaveBeenCalled()

    undo()
    expect(second.onUndo).toHaveBeenCalledOnce()
    expect(first.onUndo).not.toHaveBeenCalled()
  })

  it('状态变化通知订阅者，取消订阅后不再通知', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeUndo(listener)
    showUndo('A', { onUndo: () => {} })
    undo()
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    showUndo('B', { onUndo: () => {} })
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
