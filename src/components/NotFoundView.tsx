import { Button, Empty } from 'react-vant'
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
        <Empty description="记录不存在或已被删除" />
        <Button type="danger" round size="small" onClick={() => navigate('/', { replace: true })}>
          返回首页
        </Button>
      </div>
    </div>
  )
}
