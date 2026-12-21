/** 触发浏览器下载一个文件（备份 JSON、表格 CSV 共用） */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  // Firefox 要求链接在文档中才能触发下载
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 立即 revoke 可能导致部分浏览器下载失败，延后释放
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
