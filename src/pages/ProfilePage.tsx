import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cell, CellGroup, Progress, Tag } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { ACTIVITY_TYPES } from '../constants/activityTypes'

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

  // 统计数据
  const stats = useMemo(() => {
    const now = new Date()
    const thisYear = now.getFullYear()
    const thisMonth = now.getMonth()

    const total = activities.length
    const yearCount = activities.filter((a) => new Date(a.startTime).getFullYear() === thisYear).length
    const monthCount = activities.filter((a) => {
      const d = new Date(a.startTime)
      return d.getFullYear() === thisYear && d.getMonth() === thisMonth
    }).length

    // 类型分布
    const typeCount = ACTIVITY_TYPES.map((t) => ({
      ...t,
      count: activities.filter((a) => a.type === t.value).length,
    }))

    return { total, yearCount, monthCount, typeCount }
  }, [activities])

  const maxCount = Math.max(...stats.typeCount.map((t) => t.count), 1)

  // 数据导出（Mock）
  const handleExport = () => {
    const dataStr = JSON.stringify(activities, null, 2)
    const blob = new Blob([dataStr], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ji-yi-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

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
                percentage={t.count > 0 ? (t.count / maxCount) * 100 : 0}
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
        {ACTIVITY_TYPES.map((t) => {
          const count = stats.typeCount.find((c) => c.value === t.value)?.count ?? 0
          return (
            <Cell
              key={t.value}
              title={`${t.icon} ${t.label}`}
              value={`${count}`}
              isLink
              onClick={() => navigate(`/activities?type=${t.value}`)}
            />
          )
        })}
      </CellGroup>

      {/* 设置 */}
      <div className="section-title">──── 设置 ────</div>
      <CellGroup inset border>
        <Cell title="📤 数据导出" value="JSON 格式" isLink onClick={handleExport} />
        <Cell title="🔒 关于我们 / 隐私政策" isLink onClick={() => navigate('/privacy')} />
      </CellGroup>

      {/* 底部信息 */}
      <div className="profile-footer">
        <Tag type="default" plain>迹忆 v1.0 · MVP</Tag>
      </div>
    </div>
  )
}
