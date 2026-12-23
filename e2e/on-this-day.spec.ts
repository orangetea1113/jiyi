import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openApp } from './helpers'

/**
 * 那年今日：把「今天」定在示例数据两年后的同一天（示例数据在 2026 年 8 月，8 月 20 日有两条）。
 * setFixedTime 只固定当前时间，计时器照常运行。
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2028, 7, 20, 10))
})

const card = (page: Page) => page.getByRole('region', { name: '📅 那年今日' })

test('首页显示往年今天的记录，可进入详情，可今天不再显示', async ({ page }) => {
  await openApp(page)
  const items = card(page).getByRole('listitem')
  await expect(items).toHaveCount(2)
  await expect(items.nth(0)).toContainText('2 年前')
  await expect(items.nth(0)).toContainText('《年轮》剧本杀')
  await expect(items.nth(1)).toContainText('外滩夜景漫步')

  await items.nth(1).getByRole('button').click()
  await expect(page).toHaveURL(/\/activities\/[^/]+$/)
  await expect(page.getByRole('heading', { name: '外滩夜景漫步' })).toBeVisible()
  await page.goBack()
  await expect(card(page)).toBeVisible()

  await card(page).getByRole('button', { name: '今天不再显示' }).click()
  await expect(card(page)).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.page-loading')).toHaveCount(0)
  await expect(page.locator('.home-search')).toBeVisible()
  await expect(card(page)).toHaveCount(0)
})

test('其它日子没有往年记录时不显示', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2028, 7, 21, 10))
  await openApp(page)
  await expect(page.locator('.home-search')).toBeVisible()
  await expect(card(page)).toHaveCount(0)
})

for (const theme of ['light', 'dark'] as const) {
  test(`无障碍检查（${theme === 'light' ? '浅色' : '深色'}）`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('ji-yi-theme', t), theme)
    await openApp(page)
    await expect(card(page)).toBeVisible()
    await page.waitForTimeout(400)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .include('.on-this-day')
      .analyze()
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  })
}
