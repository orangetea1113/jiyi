import { useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { ActionSheet, Button, List, ProgressBar, Tag } from 'antd-mobile'
import ListAction from '../components/ListAction'
import { useActivityStore } from '../store/useActivityStore'
import { resolveType } from '../constants/activityTypes'
import { useActivityTypes } from '../hooks/useActivityTypes'
import { useTypeStore } from '../store/useTypeStore'
import { parseBackup, type ImportMode, type ParsedBackup } from '../utils/backup'
import { confirmDanger } from '../utils/dialog'
import { toast } from '../utils/toast'
import { APP_VERSION_LABEL, feedbackIssueUrl } from '../constants/app'
import { copyText } from '../utils/clipboard'
import { formatAmount, summarizeCost } from '../utils/cost'
import { exportBackup, exportCsv } from '../store/exportBackup'
import { availableYears } from '../utils/yearReview'
import { isDemoActivity } from '../data/mockData'
import { useBackupReminder, useBackupState } from '../hooks/useBackupReminder'
import { describeLastBackup, snoozeBackupReminder, SNOOZE_DAYS } from '../utils/backupReminder'
import { setThemePreference, THEME_OPTIONS } from '../utils/theme'
import { useTheme } from '../hooks/useTheme'
import { useWishStore } from '../store/useWishStore'
import { pressable } from '../utils/a11y'
import { countDueSoon } from '../utils/wish'

const IMPORT_ACTIONS: { key: ImportMode; text: string; description: string; danger?: boolean }[] = [
  { key: 'merge', text: '合并导入', description: '保留现有记录，相同记录取较新的版本' },
  { key: 'replace', text: '覆盖导入', description: '清空现有全部记录，替换为备份内容', danger: true },
]

/**
 * 个人中心 / 统计页（04 文档页面 5）
 *
 * 功能：
 * - 备份提醒：有一段时间没导出备份时提示（规则见 utils/backupReminder）
 * - 统计卡片：总计/今年/本月
 * - 年度回顾入口
 * - 类型分布进度条（各类型占比可视化）
 * - 花费：统计卡片显示今年 / 累计花费，花费分布按类型汇总（只计填写了花费的记录）
 * - 分类管理列表：点击跳转到筛选列表页；想去清单入口
 * - 设置入口：数据导出 / 导入、导出表格（CSV）、意见反馈（GitHub Issues）、隐私政策
 */
export default function ProfilePage() {
  const navigate = useNavigate()
  const activities = useActivityStore((s) => s.activities)
  const importActivities = useActivityStore((s) => s.importActivities)
  const wishes = useWishStore((s) => s.wishes)
  const dueSoon = countDueSoon(wishes)
  const types = useActivityTypes()
  const customTypes = useTypeStore((s) => s.types)
  const importTypes = useTypeStore((s) => s.importTypes)
  const importWishes = useWishStore((s) => s.importWishes)
  const { preference: themePreference } = useTheme()
  const [themeSheetVisible, setThemeSheetVisible] = useState(false)
  const [csvSheetVisible, setCsvSheetVisible] = useState(false)
  const themeLabel = THEME_OPTIONS.find((o) => o.value === themePreference)?.label

  const backupReminder = useBackupReminder()
  const { lastBackupAt } = useBackupState()

  const fileInputRef = useRef<HTMLInputElement>(null)
  // 已解析、等待用户选择导入方式的备份
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null)

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 允许再次选择同一个文件
    if (!file) return

    try {
      const parsed = parseBackup(await file.text())
      if (parsed.activities.length === 0 && !parsed.wishes?.length) {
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

    // 只含想去清单的备份不改动记录（覆盖时也不会清空现有记录）
    const hasActivities = backup.activities.length > 0
    const replaced = [
      hasActivities && `现有 ${activities.length} 条记录将被替换为备份中的 ${backup.activities.length} 条`,
      backup.wishes && `想去清单将被替换为备份中的 ${backup.wishes.length} 项`,
    ].filter(Boolean)
    if (
      mode === 'replace' &&
      !(await confirmDanger({
        title: '确定覆盖？',
        message: `${replaced.join('，')}，此操作不可恢复`,
        confirmText: '覆盖',
      }))
    ) {
      return
    }

    const parts: string[] = []
    // 先导入类型，记录显示时类型已存在
    if (backup.types && backup.types.length > 0 && !(await importTypes(backup.types, 'merge'))) return
    if (hasActivities) {
      const result = await importActivities(backup.activities, mode)
      if (!result) return // 写入失败：store 已提示原因
      parts.push(
        ...(mode === 'replace' ? [`已导入 ${result.added} 条`] : [`新增 ${result.added} 条`, `更新 ${result.updated} 条`]),
      )
    }
    if (backup.skipped > 0) parts.push(`跳过 ${backup.skipped} 条无效记录`)
    if (backup.wishes) {
      const result = await importWishes(backup.wishes, mode)
      if (result) parts.push(`想去清单：${mode === 'replace' ? `${result.added} 项` : `新增 ${result.added} 项`}`)
    }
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
      const type = resolveType(a.type)
      counts.set(type, (counts.get(type) ?? 0) + 1)
    }

    const typeCount = types.map((t) => ({ ...t, count: counts.get(t.value) ?? 0 }))
    const maxCount = Math.max(1, ...typeCount.map((t) => t.count))
    const cost = summarizeCost(activities)
    const yearCost = summarizeCost(activities.filter((a) => new Date(a.startTime).getFullYear() === thisYear))
    return { total: activities.length, yearCount, monthCount, typeCount, maxCount, cost, yearCost }
  }, [activities, types])

  return (
    <div className="page page-profile">
      {/* 标题栏 */}
      <div className="profile-header">
        <h1 className="profile-header__title">我的</h1>
      </div>

      {/* 备份提醒 */}
      {backupReminder && (
        <div className="backup-reminder" role="status">
          <div className="backup-reminder__text">
            <strong>💾 建议备份一下数据</strong>
            <span>
              {backupReminder.lastBackupAt === null
                ? `${backupReminder.pending} 条记录还没有备份过。数据只保存在本机浏览器中，清除浏览器数据或更换设备会丢失`
                : `上次备份在 ${describeLastBackup(backupReminder.lastBackupAt)}，之后新增或修改了 ${backupReminder.pending} 条记录`}
            </span>
          </div>
          <div className="backup-reminder__actions">
            <Button size="mini" color="primary" shape="rounded" onClick={() => void exportBackup(activities, wishes, customTypes)}>
              立即备份
            </Button>
            <Button
              size="mini"
              fill="none"
              onClick={() => {
                snoozeBackupReminder()
                toast.info(`${SNOOZE_DAYS} 天内不再提醒`)
              }}
            >
              稍后
            </Button>
          </div>
        </div>
      )}

      {/* 统计卡片 */}
      <div className="stat-card">
        <div className="stat-card__main">🎯 总计 {stats.total} 场活动</div>
        <div className="stat-card__sub">
          📅 今年 {stats.yearCount} 场 · 本月 {stats.monthCount} 场
        </div>
        {stats.cost.count > 0 && (
          <div className="stat-card__sub">
            💰 今年花费 {formatAmount(stats.yearCost.total)} · 累计 {formatAmount(stats.cost.total)}
          </div>
        )}
      </div>

      {/* 年度回顾入口 */}
      <button type="button" className="review-entry" onClick={() => navigate('/review')}>
        <span className="review-entry__title">🎉 年度回顾</span>
        <span className="review-entry__sub">看看这一年去了哪些地方 ›</span>
      </button>

      {/* 类型分布 */}
      <div className="section-title">📊 类型分布</div>
      <div className="type-dist">
        {stats.typeCount.map((t) => (
          <div key={t.value} className="type-dist__row" {...pressable(() => navigate(`/activities?type=${t.value}`))}>
            <span className="type-dist__label">
              {t.icon} {t.label}
            </span>
            <div className="type-dist__bar">
              <ProgressBar
                percent={(t.count / stats.maxCount) * 100}
                style={{ '--fill-color': t.color, '--track-width': '8px' } as CSSProperties}
              />
            </div>
            <span className="type-dist__count">{t.count} 场</span>
          </div>
        ))}
      </div>

      {/* 花费分布：有填写花费的记录时才显示 */}
      {stats.cost.count > 0 && (
        <>
          <div className="section-title">💰 花费分布</div>
          <div className="type-dist">
            {stats.cost.types.map((t) => (
              <div key={t.value} className="type-dist__row" {...pressable(() => navigate(`/activities?type=${t.value}`))}>
                <span className="type-dist__label">
                  {t.icon} {t.label}
                </span>
                <div className="type-dist__bar">
                  <ProgressBar
                    percent={(t.total / Math.max(stats.cost.types[0].total, 1)) * 100}
                    style={{ '--fill-color': t.color, '--track-width': '8px' } as CSSProperties}
                  />
                </div>
                <span className="type-dist__count type-dist__amount">{formatAmount(t.total)}</span>
              </div>
            ))}
            <div className="type-dist__note">
              平均每场 {formatAmount(stats.cost.average)} · {stats.cost.count} 场填写了花费
            </div>
          </div>
        </>
      )}

      {/* 分类管理 */}
      <div className="section-title">──── 分类管理 ────</div>
      <List mode="card" className="profile-list">
        <ListAction extra={stats.total} onClick={() => navigate('/activities')}>
          📋 全部记录
        </ListAction>
        <ListAction
          extra={dueSoon > 0 ? <span className="profile-wish-soon">{dueSoon} 个快截止 · {wishes.length}</span> : wishes.length}
          onClick={() => navigate('/wishes')}
        >
          🔖 想去清单
        </ListAction>
        {stats.typeCount.map((t) => (
          <ListAction
            key={t.value}
            extra={t.count}
            onClick={() => navigate(`/activities?type=${t.value}`)}
          >
            {t.icon} {t.label}
          </ListAction>
        ))}
      </List>

      {/* 设置 */}
      <div className="section-title">──── 设置 ────</div>
      <List mode="card" className="profile-list">
        <ListAction extra={`上次：${describeLastBackup(lastBackupAt)}`} onClick={() => void exportBackup(activities, wishes, customTypes)}>
          📤 数据导出
        </ListAction>
        <ListAction extra="Excel / WPS 可打开" onClick={() => setCsvSheetVisible(true)}>
          📊 导出表格
        </ListAction>
        <ListAction extra="从备份恢复" onClick={() => fileInputRef.current?.click()}>
          📥 数据导入
        </ListAction>
        <ListAction
          extra={customTypes.length ? `${customTypes.length} 个自定义` : '可自定义'}
          onClick={() => navigate('/types')}
        >
          🗂️ 活动类型
        </ListAction>
        <ListAction extra={themeLabel} onClick={() => setThemeSheetVisible(true)}>
          🌓 外观
        </ListAction>
        <ListAction extra="GitHub" onClick={() => window.open(feedbackIssueUrl(), '_blank', 'noopener,noreferrer')}>
          💬 意见反馈
        </ListAction>
        <ListAction onClick={() => navigate('/privacy')}>🔒 关于我们 / 隐私政策</ListAction>
      </List>

      <ActionSheet
        visible={csvSheetVisible}
        extra={
          <div className="import-sheet__extra">
            <div className="import-sheet__title">导出表格（CSV）</div>
            方便在表格软件里查看、统计；不能用来恢复数据，备份请用「数据导出」
          </div>
        }
        actions={[
          { key: 'all', text: '全部记录', onClick: () => exportCsv(activities, null) },
          ...availableYears(activities.filter((a) => !isDemoActivity(a))).map((y) => ({
            key: String(y),
            text: `${y} 年`,
            onClick: () => exportCsv(activities, y),
          })),
        ]}
        cancelText="取消"
        closeOnAction
        onClose={() => setCsvSheetVisible(false)}
      />

      <ActionSheet
        visible={themeSheetVisible}
        extra="外观"
        actions={THEME_OPTIONS.map((o) => ({
          key: o.value,
          text: o.value === themePreference ? `${o.label} ✓` : o.label,
          bold: o.value === themePreference,
          onClick: () => setThemePreference(o.value),
        }))}
        cancelText="取消"
        closeOnAction
        onClose={() => setThemeSheetVisible(false)}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={handleFileChange}
      />
      <ActionSheet
        visible={pendingImport !== null}
        extra={
          pendingImport && (
            <div className="import-sheet__extra">
              <div className="import-sheet__title">选择导入方式</div>
              备份中共 {pendingImport.activities.length} 条有效记录
              {pendingImport.wishes && `、${pendingImport.wishes.length} 个想去`}
              {pendingImport.skipped > 0 && `（${pendingImport.skipped} 条格式无效，将跳过）`}
            </div>
          )
        }
        actions={IMPORT_ACTIONS}
        cancelText="取消"
        onAction={(action) => handleImportSelect(action.key as ImportMode)}
        onClose={() => setPendingImport(null)}
      />

      {/* 底部信息 */}
      <div className="profile-footer">
        {/* 点击复制版本号，反馈问题时附上 */}
        <button
          type="button"
          className="profile-footer__version"
          onClick={async () => {
            if (await copyText(`迹忆 ${APP_VERSION_LABEL}`)) toast.success('已复制版本号', 1200)
          }}
        >
          <Tag color="default" fill="outline">
            迹忆 {APP_VERSION_LABEL}
          </Tag>
        </button>
      </div>
    </div>
  )
}
