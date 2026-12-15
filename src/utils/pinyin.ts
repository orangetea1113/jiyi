import type { PinyinMatcher } from './search'

let matcherPromise: Promise<PinyinMatcher> | null = null

/**
 * 按需加载拼音匹配（pinyin-match，约 23KB gzip，含常用汉字拼音表）。
 * 只有搜索页需要，单独分包；加载失败时清掉缓存，下次进入搜索页会重试，期间仍可按汉字搜索。
 */
export function loadPinyinMatcher(): Promise<PinyinMatcher> {
  matcherPromise ??= import('pinyin-match')
    .then(({ default: PinyinMatch }) => (text: string, keyword: string) => PinyinMatch.match(text, keyword))
    .catch((err: unknown) => {
      matcherPromise = null
      throw err
    })
  return matcherPromise
}
