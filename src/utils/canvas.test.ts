import { describe, expect, it } from 'vitest'
import { fitText, wrapText } from './canvas'

/** 每个字符宽 10（emoji 也按一个字符算） */
const measure = (s: string) => Array.from(s).length * 10

describe('fitText', () => {
  it('keeps text that fits', () => {
    expect(fitText('上海大剧院', 50, measure)).toBe('上海大剧院')
  })

  it('truncates with an ellipsis to the longest prefix that fits', () => {
    expect(fitText('上海大剧院歌剧魅影', 50, measure)).toBe('上海大剧…')
  })

  it('never splits an emoji in half', () => {
    expect(fitText('🎭🎭🎭🎭', 30, measure)).toBe('🎭🎭…')
  })

  it('falls back to just the ellipsis when nothing fits', () => {
    expect(fitText('上海', 5, measure)).toBe('…')
  })
})

describe('wrapText', () => {
  it('keeps short text on one line', () => {
    expect(wrapText('歌剧魅影', 50, 3, measure)).toEqual(['歌剧魅影'])
  })

  it('wraps character by character', () => {
    expect(wrapText('一二三四五六七', 30, 3, measure)).toEqual(['一二三', '四五六', '七'])
  })

  it('keeps line breaks and drops blank lines', () => {
    expect(wrapText('第一段\n\n\n第二段\r\n', 50, 5, measure)).toEqual(['第一段', '第二段'])
  })

  it('drops a space at the start of a wrapped line', () => {
    expect(wrapText('abc def', 30, 3, measure)).toEqual(['abc', 'def'])
  })

  it('hangs closing punctuation at the end of a line instead of starting the next one', () => {
    expect(wrapText('一二三，四五。', 30, 3, measure)).toEqual(['一二三，', '四五。'])
  })

  it('ends the last line with an ellipsis when text overflows', () => {
    expect(wrapText('一二三四五六七八', 30, 2, measure)).toEqual(['一二三', '四五…'])
  })

  it('adds an ellipsis when whole paragraphs are left out', () => {
    expect(wrapText('一\n二\n三', 30, 2, measure)).toEqual(['一', '二…'])
  })

  it('returns nothing for blank text', () => {
    expect(wrapText(' \n ', 30, 2, measure)).toEqual([])
  })
})
