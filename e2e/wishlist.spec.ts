import { expect, test } from '@playwright/test'
import { clearDemoData, formInput, navigate, openApp, recordCard, saveForm, swipeDelete, expectToast } from './helpers'

test('想去清单：添加 → 去过了 → 转成记录并从清单移除', async ({ page }) => {
  await openApp(page)
  await clearDemoData(page)
  await navigate(page, '/profile')
  await page.locator('.adm-list-item').filter({ hasText: '想去清单' }).click()
  await expect(page.locator('.empty-state')).toBeVisible()

  await page.locator('.page-nav-bar__right').filter({ hasText: '添加' }).click()
  await page.locator('.adm-list-item').filter({ hasText: '活动类型' }).click()
  await page.locator('.type-selector__item').filter({ hasText: '展览' }).click()
  await formInput(page, '想去哪儿').fill('蓬皮杜特展')
  await page.locator('.location-search input').fill('西岸美术馆')
  await formInput(page, '备注').fill('周一闭馆')
  await saveForm(page)

  const card = page.locator('.wish-card').filter({ hasText: '蓬皮杜特展' })
  await expect(card).toContainText('西岸美术馆')
  await expect(card).toContainText('周一闭馆')

  await card.getByRole('button', { name: '去过了' }).click()
  await expect(page.locator('.page-nav-bar__title')).toHaveText('去过了')
  await expect(formInput(page, '活动名称')).toHaveValue('蓬皮杜特展')
  await expect(page.locator('.location-search input')).toHaveValue('西岸美术馆')
  // 计划时的备注不带入「我的感受」
  await expect(formInput(page, '我的感受')).toHaveValue('')
  await saveForm(page)

  await expectToast(page, '已记录，并从想去清单移除')
  await expect(recordCard(page, '蓬皮杜特展')).toBeVisible()
  await navigate(page, '/wishes')
  await expect(page.locator('.wish-card')).toHaveCount(0)
})

test('想去清单：左滑删除后可撤销', async ({ page }) => {
  await openApp(page, '/wishes/new')
  await formInput(page, '想去哪儿').fill('要删的')
  await saveForm(page)
  const card = page.locator('.wish-card').filter({ hasText: '要删的' })
  await expect(card).toBeVisible()

  await swipeDelete(page, '要删的')
  await expect(card).toHaveCount(0)
  await page.locator('.undo-bar').getByRole('button', { name: '撤销' }).click()
  await expect(card).toBeVisible()
})

test('想去清单：截止日期——快截止的排在前面并标红，过期后排到最后', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 23, 10))
  await openApp(page)
  await clearDemoData(page)

  // 先加一个有截止日期的（选今天），再加一个没有的（更新加入，本来应该排在前面）
  await navigate(page, '/wishes/new')
  await formInput(page, '想去哪儿').fill('快闭展的展')
  const deadline = page.getByRole('button', { name: /^截止日期：\s*选填/ })
  await deadline.focus()
  await page.keyboard.press('Enter')
  await page.locator('.adm-picker-header-button').filter({ hasText: '确定' }).click()
  await expect(page.getByRole('button', { name: /^截止日期：\s*12月23日$/ })).toBeVisible()
  await saveForm(page)
  await expect(page).toHaveURL(/\/wishes$/)

  await navigate(page, '/wishes/new')
  await formInput(page, '想去哪儿').fill('随时能去的')
  await saveForm(page)
  await expect(page).toHaveURL(/\/wishes$/)

  const titles = page.locator('.wish-card__title')
  await expect(titles).toHaveText(['快闭展的展', '随时能去的'])
  await expect(page.locator('.wish-card').first().locator('.wish-card__deadline--soon')).toHaveText('⏰ 今天截止')
  await expect(page.locator('.list-summary')).toContainText('1 个 7 天内截止')
  await navigate(page, '/profile')
  await expect(page.locator('.adm-list-item').filter({ hasText: '想去清单' })).toContainText('1 个快截止 · 2')

  // 第二天：已结束，排到最后，不再标红
  await page.clock.setFixedTime(new Date(2026, 11, 24, 10))
  await openApp(page, '/wishes')
  await expect(titles).toHaveText(['随时能去的', '快闭展的展'])
  const ended = page.locator('.wish-card--ended')
  await expect(ended.locator('.wish-card__deadline')).toHaveText('⏰ 已于 12月23日截止')
  await expect(ended.locator('.wish-card__deadline--soon')).toHaveCount(0)
  await expect(page.locator('.list-summary')).not.toContainText('截止')

  // 清除截止日期
  await ended.locator('.wish-card__title').click()
  await page.getByRole('button', { name: '清除截止日期' }).click()
  await expect(page.getByRole('button', { name: /^截止日期：\s*选填/ })).toBeVisible()
  await saveForm(page)
  await expect(page.locator('.wish-card__deadline')).toHaveCount(0)
})
