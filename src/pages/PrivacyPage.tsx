import { useBack } from '../hooks/useBack'
import PageNavBar from '../components/PageNavBar'

/**
 * 隐私政策页（04 文档页面 5 设置入口跳转目标）
 */
export default function PrivacyPage() {
  const back = useBack('/profile')

  return (
    <div className="page">
      <PageNavBar title="隐私政策" onBack={back} />
      <div className="privacy-content">
        <h2>迹忆 · 隐私政策</h2>
        <p>最后更新日期：2026年12月12日</p>

        <h3>1. 数据存储</h3>
        <p>迹忆是一款个人活动记录工具，所有活动记录与照片仅保存在您当前浏览器的本地存储（IndexedDB）中，没有服务器，也不会上传。清除浏览器网站数据会删除这些记录，建议定期导出备份。</p>

        <h3>2. 照片</h3>
        <p>添加照片时由您通过系统文件选择器主动选取，照片会在本地压缩后保存，不会上传。本应用不申请相机、定位等设备权限。</p>

        <h3>3. 地点搜索</h3>
        <p>启用地点搜索时，您输入的地点关键词会发送至高德开放平台的地点搜索服务以获取地址与坐标，该过程适用高德的隐私政策。不使用搜索、直接手动填写地点时不会发送任何内容。</p>

        <h3>4. 数据导出、导入与删除</h3>
        <p>您可以在「我的 → 数据导出」中随时导出全部记录为 JSON 文件，并通过「数据导入」从备份恢复。您也可以在记录详情页或列表中删除任意一条记录，删除操作不可恢复。</p>

        <h3>5. 不收集个人信息</h3>
        <p>本应用不收集您的姓名、手机号、设备标识等个人信息，不包含用户登录/注册系统，不做任何用户行为追踪或分析。</p>

        <h3>6. 联系我们</h3>
        <p>如有隐私相关问题，请通过应用内反馈渠道联系开发者。</p>

        <p className="privacy-content__note">本政策可能随版本更新而调整，以最新版本为准。</p>
      </div>
    </div>
  )
}
