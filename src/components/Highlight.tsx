import { splitHighlight } from '../utils/search'

interface HighlightProps {
  text: string
  /** 已归一化的关键词（utils/search 的 parseKeywords 结果） */
  keywords: readonly string[]
}

/** 把文本中命中的关键词包上 <mark>，用于搜索结果 */
export default function Highlight({ text, keywords }: HighlightProps) {
  return (
    <>
      {splitHighlight(text, keywords).map((part, i) =>
        part.hit ? (
          <mark key={i} className="search-mark">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  )
}
