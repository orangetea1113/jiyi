import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ActionSheet, Cell, CellGroup, Progress, Tag } from 'react-vant'
import { useActivityStore } from '../store/useActivityStore'
import { ACTIVITY_TYPES } from '../constants/activityTypes'
import { formatDateForFile } from '../utils/date'
import { parseBackup, type ImportMode, type ParsedBackup } from '../utils/backup'
import { confirmDanger } from '../utils/dialog'
import { toast } from '../utils/toast'
import { isDemoActivity } from '../data/mockData'
import type { Activity } from '../types'

/** 导出为 JSON 文件下载（不含示例记录） */
function exportJson(all: Activity[]) {
  const activities = all.filter((a) => !isDemoActivity(a))
  if (activities.length === 0) {
    toast.info('还没有自己的记录可以导出')
    return
  }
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

const IMPORT_ACTIONS: { name: string; subname: string; color?: string; mode: ImportMode }[] = [
  { name: '合并导入', subname: '保留现有记录，相同记录取较新的版本', mode: 'merge' },
  { name: '覆盖导入', subname: '清空现有全部记录，替换为备份内容', color: '#ee0a24', mode: 'replace' },
]

/**
 * 个人中心 / 统计页（04 文档页面 5）
 *
 * 功能：
 * - 统计卡片：总计/今年/本月
 * - 类型分布进度条（各类型占比可视化）
 * - 分类管理列表：点击跳转到筛选列表页
 * - 设置入口：数据导出 / 导入、隐私政策
 */
export default function ProfilePage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)
  const importActivities = useActivityStore((s) => s.importActivities)

  const fileInputRef = useRef<HTMLInputElement>(null)
  // 已解析、等待用户选择导入方式的备份
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null)

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 允许再次选择同一个文件
    if (!file) return

    try {
      const parsed = parseBackup(await file.text())
      if (parsed.activities.length === 0) {
        toast.fail('文件中没有可导入的记录')
        return
      }
      setPendingImport(parsed)
    } catch (err) {
      toast.fail(err instanceof Error ? err.message : '文件读取失败')
    }
  }

  const handleImportSelect = async (mode: ImportMode) => {
    const backup = pendingImport
    setPendingImport(null)
    if (!backup) return

    if (
      mode === 'replace' &&
      !(await confirmDanger({
        title: '确定覆盖？',
        message: `现有 ${activities.length} 条记录将被替换为备份中的 ${backup.activities.length} 条，此操作不可恢复`,
        confirmText: '覆盖',
      }))
    ) {
      return
    }

    const result = await importActivities(backup.activities, mode)
    if (!result) return // 写入失败：store 已提示原因

    const parts =
      mode === 'replace'
        ? [`已导入 ${result.added} 条`]
        : [`新增 ${result.added} 条`, `更新 ${result.updated} 条`]
    if (backup.skipped > 0) parts.push(`跳过 ${backup.skipped} 条无效记录`)
    toast.success(parts.join('\n'), 2000)
  }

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
        <Cell
          title="📥 数据导入"
          value="从备份恢复"
          isLink
          onClick={() => fileInputRef.current?.click()}
        />
        <Cell title="🔒 关于我们 / 隐私政策" isLink onClick={() => navigate('/privacy')} />
      </CellGroup>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={handleFileChange}
      />
      <ActionSheet
        visible={pendingImport !== null}
        title="选择导入方式"
        description={
          pendingImport &&
          `备份中共 ${pendingImport.activities.length} 条有效记录` +
            (pendingImport.skipped > 0 ? `（${pendingImport.skipped} 条格式无效，将跳过）` : '')
        }
        actions={IMPORT_ACTIONS}
        cancelText="取消"
        onSelect={(_, index) => handleImportSelect(IMPORT_ACTIONS[index].mode)}
        onCancel={() => setPendingImport(null)}
        onClose={() => setPendingImport(null)}
      />

      {/* 底部信息 */}
      <div className="profile-footer">
        <Tag type="default" plain>迹忆 v1.0 · MVP</Tag>
      </div>
    </div>
  )
}
