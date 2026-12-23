import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openApp } from './helpers'

/** 示例记录：《不眠之夜》，有照片、同行人和感受 */
const DEMO_ID = 'mock-001'
const TITLE = '《不眠之夜》沉浸式剧场'

const dialog = (page: Page) => page.getByRole('dialog', { name: '分享图已生成' })
const preview = (page: Page) => dialog(page).getByRole('img', { name: `「${TITLE}」分享图` })

async function openPoster(page: Page) {
  await openApp(page, `/activities/${DEMO_ID}`)
  await page.getByRole('button', { name: '📤 生成分享图' }).click()
  await expect(preview(page)).toBeVisible()
}

test('详情页生成分享图：可预览、切换显示内容、保存', async ({ page }) => {
  await openPoster(page)
  // 宽 1080 的 JPEG
  const size = await preview(page).evaluate((img: HTMLImageElement) => [img.naturalWidth, img.src.slice(0, 23)])
  expect(size).toEqual([1080, 'data:image/jpeg;base64,'])

  // 去掉感受后重新生成：图片变了，而且变矮了
  const before = await preview(page).evaluate((img: HTMLImageElement) => [img.src, img.naturalHeight] as const)
  const note = dialog(page).getByRole('checkbox', { name: '显示我的感受' })
  await expect(note).toBeChecked()
  await note.click()
  await expect(note).not.toBeChecked()
  // 整套测试并行跑时重新绘制可能超过默认的 5 秒
  await expect
    .poll(() => preview(page).evaluate((img: HTMLImageElement) => img.src), { timeout: 15_000 })
    .not.toBe(before[0])
  const height = await preview(page).evaluate((img: HTMLImageElement) => img.naturalHeight)
  expect(height).toBeLessThan(before[1])
  await expect(dialog(page).getByRole('checkbox', { name: '显示同行人' })).toBeChecked()

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog(page).getByRole('button', { name: '保存图片' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('jiyi-2026-08-18.jpg')
})

for (const theme of ['light', 'dark'] as const) {
  test(`分享图弹层无障碍检查（${theme === 'light' ? '浅色' : '深色'}）`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('ji-yi-theme', t), theme)
    await openPoster(page)
    await page.waitForTimeout(400)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .include('.share-poster')
      .analyze()
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  })
}
