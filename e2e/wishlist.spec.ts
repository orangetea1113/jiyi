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
