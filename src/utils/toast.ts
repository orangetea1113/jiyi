import { Toast } from 'antd-mobile'

/**
 * 轻提示统一入口（封装 antd-mobile Toast）
 *
 * 业务代码只依赖这里，不直接引用组件库：换库或调整样式时只改这一个文件。
 * 同一时间只显示一条，新提示会替换旧提示。消息中的换行（\n）会原样换行显示。
 */
const show = (content: string, icon: 'success' | 'fail' | undefined, duration: number) =>
  Toast.show({ content, icon, duration })

export const toast = {
  /** 纯文字提示 */
  info: (message: string, duration = 2000) => show(message, undefined, duration),
  success: (message: string, duration = 1500) => show(message, 'success', duration),
  fail: (message: string, duration = 2000) => show(message, 'fail', duration),
  clear: () => Toast.clear(),
}
