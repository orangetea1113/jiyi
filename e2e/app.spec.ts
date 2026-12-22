import { expect, test } from '@playwright/test'
import { navigate, openApp } from './helpers'

test.describe('首次打开与导航', () => {
  test('写入示例数据，四个 Tab 都能打开', async ({ page }) => {
    await openApp(page)
    await expect(page.locator('.demo-notice')).toContainText('16 条示例记录')

    await page.locator('.adm-tab-bar-item').filter({ hasText: '足迹' }).click()
    await expect(page).toHaveURL(/\/map$/)
    await expect(page.locator('.footprint-map svg, .footprint-map__province').first()).toBeVisible()

    await page.locator('.adm-tab-bar-item').filter({ hasText: '我的' }).click()
    await expect(page.locator('.stat-card')).toContainText('总计 16 场活动')

    await page.locator('.adm-tab-bar-item').filter({ hasText: '时间线' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('「全部」视图按月分组；从详情返回后视图保持', async ({ page }) => {
    await openApp(page, '/')
    await page.locator('.view-tabs .adm-tabs-tab').filter({ hasText: '全部' }).click()
    await expect(page).toHaveURL(/view=all/)
    await expect(page.locator('.timeline-all__month').first()).toContainText('2026年8月')

    await page.locator('.record-card').first().click()
    await expect(page).toHaveURL(/\/activities\/mock-/)
    await page.locator('.page-nav-bar__back').click()
    await expect(page).toHaveURL(/view=all/)
    await expect(page.locator('.timeline-all__month').first()).toBeVisible()
  })

  test('搜索：中文与拼音首字母', async ({ page }) => {
    await openApp(page)
    await page.locator('.home-search').click()
    const input = page.locator('.adm-search-bar input, input[type="search"]').first()
    await input.fill('不眠')
    await expect(page.locator('.record-card__title').first()).toContainText('不眠之夜')

    await input.fill('bmzy')
    await expect(page.locator('.record-card__title').first()).toContainText('不眠之夜')
  })

  test('深色模式：切换后生效，刷新后保持', async ({ page }) => {
    await openApp(page, '/profile')
    await page.locator('.adm-list-item').filter({ hasText: '外观' }).click()
    await page.locator('.adm-action-sheet-button-item').filter({ hasText: '深色' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-prefers-color-scheme', 'dark')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-prefers-color-scheme', 'dark')
    await expect(page.locator('.adm-list-item').filter({ hasText: '外观' })).toContainText('深色')

    await navigate(page, '/')
    await expect(page.locator('html')).toHaveAttribute('data-prefers-color-scheme', 'dark')
  })
})
