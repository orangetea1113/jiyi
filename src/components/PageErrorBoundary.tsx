import { Component, type ReactNode, type ErrorInfo } from 'react'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
}

/**
 * 页面级错误边界：子组件渲染崩溃时显示 fallback UI，
 * 防止错误冒泡导致整个 AppLayout（含底部导航栏）unmount。
 */
export default class PageErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[PageErrorBoundary]', error, errorInfo)
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div style={{ padding: '40px 16px', textAlign: 'center' }}>
            <p style={{ color: '#999', fontSize: '14px' }}>页面加载出错</p>
            <button
              onClick={() => this.setState({ hasError: false })}
              style={{
                marginTop: '12px',
                padding: '6px 20px',
                border: '1px solid #ee0a24',
                borderRadius: '4px',
                background: '#fff',
                color: '#ee0a24',
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              重试
            </button>
          </div>
        )
      )
    }

    return this.props.children
  }
}
