import { expect, test } from '@playwright/test'
import {
  clearDemoData,
  confirmDialog,
  createRecord,
  fillRecordForm,
  navigate,
  openApp,
  recordCard,
  saveForm,
  swipeDelete,
  expectToast,
} from './helpers'

test('自定义类型：新建并使用，删除后记录改归「其他」', async ({ page }) => {
  await openApp(page)
  await clearDemoData(page)

  // 在「记录」的类型选择里直接新建，建好后直接进入新建页
  await page.locator('.adm-tab-bar-item').filter({ hasText: '记录' }).click()
  await page.locator('.type-selector__item').filter({ hasText: '新建类型' }).click()
  await page.locator('.type-editor input').first().fill('演唱会')
  await page.locator('.type-editor__icon').first().click()
  await page.locator('.type-editor .adm-button').filter({ hasText: '添加' }).click()

  await expect(page.locator('.adm-list-item').filter({ hasText: '活动类型' })).toContainText('演唱会')
  await fillRecordForm(page, { title: '跨年演唱会' })
  await saveForm(page)
  await expect(recordCard(page, '跨年演唱会').locator('.record-card__type')).toContainText('演唱会')

  // 筛选栏出现新类型
  await page.locator('.type-pill').filter({ hasText: '演唱会' }).click()
  await expect(page.locator('.record-card')).toHaveCount(1)

  // 重名校验
  await navigate(page, '/types')
  await page.locator('.page-nav-bar__right').filter({ hasText: '新建' }).click()
  await page.locator('.type-editor input').first().fill('展览')
  await page.locator('.type-editor .adm-button').filter({ hasText: '添加' }).click()
  await expectToast(page, '已有「展览」类型')
  await page.locator('.adm-popup-close-icon').last().click()

  // 删除：提示影响的记录数，记录改归「其他」
  await swipeDelete(page, '演唱会')
  await expect(page.locator('.adm-dialog-content, .adm-modal-content')).toContainText('1 条记录将改归「其他」')
  await confirmDialog(page, '删除')
  await expect(page.locator('.adm-swipe-action')).toHaveCount(0)

  await navigate(page, '/')
  await expect(page.locator('.type-pill').filter({ hasText: '演唱会' })).toHaveCount(0)
  await expect(recordCard(page, '跨年演唱会').locator('.record-card__type')).toContainText('其他')
})

test('自定义类型参与年度回顾的类型分布', async ({ page }) => {
  await openApp(page)
  await clearDemoData(page)
  await navigate(page, '/types')
  await page.locator('.type-manage__empty').click()
  await page.locator('.type-editor input').first().fill('桌游')
  await page.locator('.type-editor .adm-button').filter({ hasText: '添加' }).click()
  await expect(page.locator('.adm-swipe-action').filter({ hasText: '桌游' })).toBeVisible()
  await navigate(page, '/')
  await createRecord(page, '桌游', { title: '狼人杀' })

  await navigate(page, `/review?year=${new Date().getFullYear()}`)
  await expect(page.locator('.review-types__row').filter({ hasText: '桌游' })).toContainText('1')
})
