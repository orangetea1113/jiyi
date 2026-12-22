import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SearchBar, type SearchBarRef } from 'antd-mobile'
import { useActivityStore } from '../store/useActivityStore'
import { isActivityType } from '../constants/activityTypes'
import { useBack } from '../hooks/useBack'
import { parseKeywords, searchActivities, type PinyinMatcher } from '../utils/search'
import { loadPinyinMatcher } from '../utils/pinyin'
import { addSearchHistory, clearSearchHistory, loadSearchHistory } from '../utils/searchHistory'
import ActivityCard from '../components/ActivityCard'
import EmptyState from '../components/EmptyState'
import TypeFilterBar from '../components/TypeFilterBar'
import type { ActivityType } from '../types'

/**
 * 搜索页（从时间线顶部搜索框进入）
 *
 * - 关键词与类型筛选保存在 URL（?q=&type=），从详情页返回时结果与滚动位置都还在
 * - 匹配规则见 utils/search：标题、地点、地址、城市、备注、类型名，多个关键词用空格分隔；
 *   拼音匹配库进入页面后按需加载，加载完成前只按文字匹配
 * - 未输入时展示搜索历史（仅存本机）；按回车或点开某条结果时记入历史
 */
export default function SearchPage() {
  const back = useBack('/')
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const rawType = params.get('type')
  const type = isActivityType(rawType) ? rawType : null

  const activities = useActivityStore((s) => s.activities)
  const [history, setHistory] = useState(loadSearchHistory)
  const inputRef = useRef<SearchBarRef>(null)
  const [pinyin, setPinyin] = useState<PinyinMatcher | null>(null)

  useEffect(() => {
    let alive = true
    loadPinyinMatcher().then(
      // 函数本身作为 state：需包一层，否则会被当成 updater 调用
      (m) => alive && setPinyin(() => m),
      () => {}, // 加载失败（离线且未缓存等）：退化为只按文字搜索
    )
    return () => {
      alive = false
    }
  }, [])

  // 输入时优先响应输入框，结果列表稍后更新
  const deferredQuery = useDeferredValue(query)
  const keywords = useMemo(() => parseKeywords(deferredQuery), [deferredQuery])
  const hits = useMemo(
    () => searchActivities(activities, deferredQuery, type, pinyin),
    [activities, deferredQuery, type, pinyin],
  )

  const update = (next: { q?: string; type?: ActivityType | null }) => {
    // 从地址栏读最新参数：setSearchParams(fn) 传入的是本次渲染时的旧快照，
    // 连续两次更新（如点类型后立刻清空输入框）之间没有重新渲染时，后一次会把前一次覆盖掉
    const p = new URLSearchParams(window.location.search)
    if (next.q !== undefined) {
      if (next.q) p.set('q', next.q)
      else p.delete('q')
    }
    if (next.type !== undefined) {
      if (next.type) p.set('type', next.type)
      else p.delete('type')
    }
    // 每次输入都替换当前历史记录，返回键直接回到进入搜索前的页面
    setParams(p, { replace: true })
  }

  const remember = (q: string) => setHistory(addSearchHistory(q))

  const handleSubmit = (q: string) => {
    remember(q)
    inputRef.current?.blur() // 收起手机键盘，露出结果
  }

  const searchFromHistory = (q: string) => {
    update({ q })
    remember(q)
  }

  const handleClearHistory = () => {
    clearSearchHistory()
    setHistory([])
  }

  return (
    <div className="page page-search">
      <h1 className="sr-only">搜索记录</h1>
      <div className="search-header">
        <SearchBar
          ref={inputRef}
          value={query}
          // 新进入（没带关键词）时自动聚焦弹出键盘；从详情页返回到已有结果时不弹
          autoFocus={!query}
          placeholder="搜索标题、地点、备注，支持拼音"
          maxLength={50}
          // 默认只在聚焦时显示「取消」；本页没有顶部返回按钮，需始终显示
          showCancelButton={() => true}
          cancelText="取消"
          clearOnCancel={false}
          onChange={(q) => update({ q })}
          onSearch={handleSubmit}
          onCancel={back}
        />
      </div>

      {keywords.length === 0 ? (
        <div className="search-home">
          {history.length > 0 && (
            <section className="search-history">
              <div className="search-history__header">
                <span>搜索历史</span>
                <button type="button" className="search-history__clear" onClick={handleClearHistory}>
                  清空
                </button>
              </div>
              <div className="search-history__list">
                {history.map((q) => (
                  <button type="button" key={q} className="search-history__item" onClick={() => searchFromHistory(q)}>
                    {q}
                  </button>
                ))}
              </div>
            </section>
          )}
          <p className="search-home__tip">
            可搜索标题、地点、地址、城市、备注和活动类型，支持拼音
            <br />
            多个关键词用空格分隔，如「上海 话剧」「shanghai bwg」
          </p>
        </div>
      ) : (
        <>
          <TypeFilterBar active={type ?? 'all'} onChange={(t) => update({ type: t === 'all' ? null : t })} />
          <div className="list-summary">找到 {hits.length} 条记录</div>
          {hits.length > 0 ? (
            // 点开结果（捕获阶段，早于卡片跳转）时记入搜索历史
            <div className="card-list" onClickCapture={() => remember(deferredQuery)}>
              {hits.map((h) => (
                <ActivityCard
                  key={h.activity.id}
                  activity={h.activity}
                  keywords={keywords}
                  snippet={h.snippet}
                  pinyin={pinyin}
                />
              ))}
            </div>
          ) : (
            <EmptyState text={type ? '该类型下没有找到相关记录' : '没有找到相关记录，试试更短的关键词'} />
          )}
        </>
      )}
    </div>
  )
}
