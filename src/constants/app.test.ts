import { describe, expect, it } from 'vitest'
import { APP_COMMIT, APP_VERSION, APP_VERSION_LABEL, FEEDBACK_URL, feedbackIssueUrl } from './app'

describe('版本信息', () => {
  it('构建时注入：版本号为提交日期', () => {
    expect(APP_VERSION).toMatch(/^\d{4}\.\d{2}\.\d{2}$/)
    expect(APP_VERSION_LABEL.startsWith(APP_VERSION)).toBe(true)
    if (APP_COMMIT) expect(APP_VERSION_LABEL).toBe(`${APP_VERSION} · ${APP_COMMIT}`)
  })

  it('反馈链接新建 Issue，正文带上版本号', () => {
    const url = new URL(feedbackIssueUrl())
    expect(url.href.startsWith(`${FEEDBACK_URL}/new?`)).toBe(true)
    expect(url.searchParams.get('body')).toContain(`迹忆版本：${APP_VERSION_LABEL}`)
  })
})
