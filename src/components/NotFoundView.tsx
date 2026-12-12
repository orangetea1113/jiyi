import { Button } from 'antd-mobile'
import { useNavigate } from 'react-router-dom'
import { useBack } from '../hooks/useBack'
import PageNavBar from './PageNavBar'

/** 记录不存在（已删除 / 链接错误）时的整页提示 */
export default function NotFoundView({ title }: { title: string }) {
  const navigate = useNavigate()
  const back = useBack()

  return (
    <div className="page">
      <PageNavBar title={title} onBack={back} />
      <div className="empty-state">
        <div className="empty-state__icon">🔍</div>
        <p className="empty-state__text">记录不存在或已被删除</p>
        <Button color="danger" shape="rounded" size="small" onClick={() => navigate('/', { replace: true })}>
          返回首页
        </Button>
      </div>
    </div>
  )
}
