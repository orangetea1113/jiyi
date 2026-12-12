import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from 'antd-mobile'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  error: Error | null
}

/** 懒加载 chunk 下载失败（网络断开 / 发版后旧 chunk 被删除） */
const isChunkLoadError = (err: Error) =>
  /dynamically imported module|Loading chunk|Importing a module script failed/i.test(err.message)

/**
 * 页面级错误边界：子组件渲染崩溃时显示兜底 UI，
 * 防止错误冒泡导致整个应用白屏。
 */
export default class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[PageErrorBoundary]', error, errorInfo)
  }

  private handleRetry = () => {
    // React.lazy 会缓存失败的 import，重新渲染无效，只能刷新页面
    if (this.state.error && isChunkLoadError(this.state.error)) {
      window.location.reload()
      return
    }
    this.setState({ error: null })
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    if (this.props.fallback) return this.props.fallback

    return (
      <div className="error-fallback">
        <p>页面加载出错</p>
        <Button color="danger" fill="outline" size="small" shape="rounded" onClick={this.handleRetry}>
          重试
        </Button>
      </div>
    )
  }
}
