// 构建时由 vite.config.ts 的 define 注入（见 buildInfo()）

/** 版本号：最近一次提交的日期，如「2026.12.19」 */
declare const __APP_VERSION__: string
/** 最近一次提交的短 hash；工作区有未提交改动时带「-dirty」，取不到 git 信息时为空字符串 */
declare const __APP_COMMIT__: string
