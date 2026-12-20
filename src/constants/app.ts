/** 意见反馈与隐私问题的联系渠道：GitHub Issues（公开可见） */
export const FEEDBACK_URL = 'https://github.com/orangetea1113/jiyi/issues'

/** 版本号（最近一次提交的日期）与提交 hash，构建时注入 */
export const APP_VERSION = __APP_VERSION__
export const APP_COMMIT = __APP_COMMIT__
/** 展示用：「2026.12.19 · bff39d5」 */
export const APP_VERSION_LABEL = APP_COMMIT ? `${APP_VERSION} · ${APP_COMMIT}` : APP_VERSION

/** 新建反馈 Issue，正文预先带上版本号，便于定位问题 */
export const feedbackIssueUrl = () =>
  `${FEEDBACK_URL}/new?body=${encodeURIComponent(`\n\n---\n迹忆版本：${APP_VERSION_LABEL}`)}`
