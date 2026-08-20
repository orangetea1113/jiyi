import { useNavigate } from 'react-router-dom'
import { NavBar } from 'react-vant'

/**
 * 隐私政策页（04 文档页面 5 设置入口跳转目标）
 */
export default function PrivacyPage() {
  const navigate = useNavigate()

  return (
    <div className="page">
      <NavBar
        title="隐私政策"
        leftText="返回"
        leftArrow
        onClickLeft={() => navigate(-1)}
      />
      <div className="privacy-content">
        <h2>迹忆 · 隐私政策</h2>
        <p>最后更新日期：2026年8月19日</p>

        <h3>1. 数据存储</h3>
        <p>迹忆是一款个人活动记录工具，所有活动数据默认保存在您设备的本地存储中。我们不会在未经您明确许可的情况下上传任何个人数据。</p>

        <h3>2. 权限说明</h3>
        <p>本应用可能申请以下权限：</p>
        <p>· 相机权限：用于拍票根/海报 OCR 识别；</p>
        <p>· 相册权限：用于上传活动照片；</p>
        <p>· 定位权限：用于足迹地图功能（可选）。</p>
        <p>所有权限仅在您主动触发相关功能时申请，您可以随时在系统设置中收回。</p>

        <h3>3. OCR 识别</h3>
        <p>当您使用「拍票根」功能时，图片将上传至识别服务进行文字提取。识别完成后，图片数据不会被永久存储。我们建议您在识别前遮盖票根上的个人信息。</p>

        <h3>4. 数据导出与删除</h3>
        <p>您可以在「我的 → 数据导出」中随时导出全部数据为 JSON 文件。您也可以在记录详情页删除任意一条记录，删除操作不可恢复。</p>

        <h3>5. 不收集个人信息</h3>
        <p>本应用不收集您的姓名、手机号、设备标识等个人信息，不包含用户登录/注册系统，不做任何用户行为追踪或分析。</p>

        <h3>6. 联系我们</h3>
        <p>如有隐私相关问题，请通过应用内反馈渠道联系开发者。</p>

        <p className="privacy-content__note">本政策可能随版本更新而调整，以最新版本为准。</p>
      </div>
    </div>
  )
}
