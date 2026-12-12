import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cell, CellGroup, Progress, Tag } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { ACTIVITY_TYPES } from '../constants/activityTypes'
import { formatDateForFile } from '../utils/date'
import type { Activity } from '../types'

/** 导出为 JSON 文件下载 */
function exportJson(activities: Activity[]) {
  const blob = new Blob([JSON.stringify(activities, null, 2)], { type: 'application/json' })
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
}

/**
 * 个人中心 / 统计页（04 文档页面 5）
 *
 * 功能：
 * - 统计卡片：总计/今年/本月
 * - 类型分布进度条（各类型占比可视化）
 * - 分类管理列表：点击跳转到筛选列表页
 * - 设置入口：数据导出、隐私政策
 */
export default function ProfilePage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)

  // 统计数据（单次遍历）
  const stats = useMemo(() => {
    const now = new Date()
    const thisYear = now.getFullYear()
    const thisMonth = now.getMonth()

    let yearCount = 0
    let monthCount = 0
    const counts = new Map<string, number>()
    for (const a of activities) {
      const d = new Date(a.startTime)
      if (d.getFullYear() === thisYear) {
        yearCount++
        if (d.getMonth() === thisMonth) monthCount++
      }
      counts.set(a.type, (counts.get(a.type) ?? 0) + 1)
    }

    const typeCount = ACTIVITY_TYPES.map((t) => ({ ...t, count: counts.get(t.value) ?? 0 }))
    const maxCount = Math.max(1, ...typeCount.map((t) => t.count))
    return { total: activities.length, yearCount, monthCount, typeCount, maxCount }
  }, [activities])

  return (
    <div className="page page-profile">
      {/* 标题栏 */}
      <div className="profile-header">
        <span className="profile-header__title">我的</span>
      </div>

      {/* 统计卡片 */}
      <div className="stat-card">
        <div className="stat-card__main">🎯 总计 {stats.total} 场活动</div>
        <div className="stat-card__sub">
          📅 今年 {stats.yearCount} 场 · 本月 {stats.monthCount} 场
        </div>
      </div>

      {/* 类型分布 */}
      <div className="section-title">📊 类型分布</div>
      <div className="type-dist">
        {stats.typeCount.map((t) => (
          <div key={t.value} className="type-dist__row" onClick={() => navigate(`/activities?type=${t.value}`)}>
            <span className="type-dist__label">
              {t.icon} {t.label}
            </span>
            <div className="type-dist__bar">
              <Progress
                percentage={(t.count / stats.maxCount) * 100}
                color={t.color}
                strokeWidth="8"
                showPivot={false}
              />
            </div>
            <span className="type-dist__count">{t.count} 场</span>
          </div>
        ))}
      </div>

      {/* 分类管理 */}
      <div className="section-title">──── 分类管理 ────</div>
      <CellGroup inset border>
        <Cell
          title="📋 全部记录"
          value={`${stats.total}`}
          isLink
          onClick={() => navigate('/activities')}
        />
        {stats.typeCount.map((t) => (
          <Cell
            key={t.value}
            title={`${t.icon} ${t.label}`}
            value={`${t.count}`}
            isLink
            onClick={() => navigate(`/activities?type=${t.value}`)}
          />
        ))}
      </CellGroup>

      {/* 设置 */}
      <div className="section-title">──── 设置 ────</div>
      <CellGroup inset border>
        <Cell title="📤 数据导出" value="JSON 格式" isLink onClick={() => exportJson(activities)} />
        <Cell title="🔒 关于我们 / 隐私政策" isLink onClick={() => navigate('/privacy')} />
      </CellGroup>

      {/* 底部信息 */}
      <div className="profile-footer">
        <Tag type="default" plain>迹忆 v1.0 · MVP</Tag>
      </div>
    </div>
  )
}
