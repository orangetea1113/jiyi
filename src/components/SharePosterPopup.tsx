import { Button, Popup } from 'antd-mobile'
import { toast } from '../utils/toast'

export interface Poster {
  /** dataURL：微信等内置浏览器长按 blob: 图片无法保存，dataURL 可以 */
  src: string
  file: File
}

interface SharePosterPopupProps {
  poster: Poster | null
  onClose: () => void
}

/** 系统分享面板能否直接发送图片文件（多数手机浏览器支持，桌面浏览器多数不支持） */
const canShareFile = (file: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })

/**
 * 分享图预览：
 * - 支持文件分享时，「分享给朋友」调起系统分享面板
 * - 「保存图片」触发下载；微信等内置浏览器不能下载，提示长按图片保存
 */
export default function SharePosterPopup({ poster, onClose }: SharePosterPopupProps) {
  const share = async () => {
    if (!poster) return
    try {
      await navigator.share({ files: [poster.file], title: poster.file.name })
    } catch (err) {
      // 用户在分享面板里取消不算失败
      if (err instanceof DOMException && err.name === 'AbortError') return
      toast.info('分享失败，可长按图片保存后再发送')
    }
  }

  const save = () => {
    if (!poster) return
    const a = document.createElement('a')
    a.href = poster.src
    a.download = poster.file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  return (
    <Popup
      visible={poster !== null}
      onMaskClick={onClose}
      onClose={onClose}
      bodyClassName="share-poster"
      showCloseButton
    >
      {poster && (
        <div className="share-poster__dialog" role="dialog" aria-modal="true" aria-labelledby="share-poster-title">
          <h2 id="share-poster-title" className="share-poster__title">分享图已生成</h2>
          <div className="share-poster__preview">
            <img src={poster.src} alt="年度回顾分享图" />
          </div>
          <div className="share-poster__hint">长按图片可保存或直接发送给朋友</div>
          <div className="share-poster__actions">
            <Button block shape="rounded" onClick={save}>
              保存图片
            </Button>
            {canShareFile(poster.file) && (
              <Button block shape="rounded" color="primary" onClick={share}>
                分享给朋友
              </Button>
            )}
          </div>
        </div>
      )}
    </Popup>
  )
}
