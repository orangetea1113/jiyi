import { expect, test } from '@playwright/test'
import {
  clearDemoData,
  confirmDialog,
  createRecord,
  fillRecordForm,
  formInput,
  navigate,
  openApp,
  recordCard,
  saveForm,
  startNewRecord,
  expectToast,
} from './helpers'

test.beforeEach(async ({ page }) => {
  await openApp(page)
  await clearDemoData(page)
})

test('新建记录：详情页显示所有字段，统计随之更新', async ({ page }) => {
  await createRecord(page, '演出', {
    title: '话剧《雷雨》',
    location: '上海大剧院',
    cost: '280',
    companions: '小林，阿杰',
    tags: '#经典 #话剧',
    note: '第三幕太精彩了',
  })
  await expectToast(page, '已记录')

  // 本月列表里能看到
  const card = recordCard(page, '话剧《雷雨》')
  await expect(card).toBeVisible()
  await expect(card.locator('.record-card__type')).toContainText('演出')

  await card.click()
  const info = page.locator('.detail-info')
  await expect(info.locator('.detail-info__title')).toHaveText('话剧《雷雨》')
  await expect(info).toContainText('上海大剧院')
  await expect(info).toContainText('¥280')
  await expect(info.locator('.detail-info__companion')).toHaveText(['小林', '阿杰'])
  await expect(info.locator('.detail-info__tags .label-chip')).toHaveText(['#经典', '#话剧'])
  await expect(page.locator('.detail-note')).toContainText('第三幕太精彩了')

  // 点同行人：列出一起去过的记录
  await info.locator('.detail-info__companion', { hasText: '阿杰' }).click()
  await expect(page.locator('.page-nav-bar__title')).toContainText('和 阿杰')
  await expect(page.locator('.list-summary')).toContainText('共 1 条记录')

  await navigate(page, '/profile')
  await expect(page.locator('.stat-card')).toContainText('总计 1 场活动')
  await expect(page.locator('.stat-card')).toContainText('¥280')
})

test('编辑记录：修改名称与类型', async ({ page }) => {
  await createRecord(page, '展览', { title: '旧名字' })
  await recordCard(page, '旧名字').click()
  await page.locator('.page-nav-bar__right').filter({ hasText: '编辑' }).click()

  await formInput(page, '活动名称').fill('新名字')
  await page.locator('.adm-list-item').filter({ hasText: '活动类型' }).click()
  await page.locator('.type-selector__item').filter({ hasText: '密室' }).click()
  await saveForm(page)

  await expect(page.locator('.detail-info__title')).toHaveText('新名字')
  await expect(page.locator('.detail-info .adm-tag')).toContainText('密室')
})

test('删除记录后可撤销；不撤销则真正删除', async ({ page }) => {
  await createRecord(page, '展览', { title: '要删除的' })
  await recordCard(page, '要删除的').click()
  await page.getByRole('button', { name: '删除记录' }).click()

  await expect(page).toHaveURL(/\/$/)
  const undoBar = page.locator('.undo-bar')
  await expect(undoBar).toContainText('已删除「要删除的」')
  await undoBar.getByRole('button', { name: '撤销' }).click()
  await expect(recordCard(page, '要删除的')).toBeVisible()

  await recordCard(page, '要删除的').click()
  await page.getByRole('button', { name: '删除记录' }).click()
  await expect(undoBar).toBeVisible()
  await expect(undoBar).toBeHidden({ timeout: 8_000 })
  await page.reload()
  await expect(recordCard(page, '要删除的')).toHaveCount(0)
})

test('新建记录的草稿：刷新后可恢复', async ({ page }) => {
  await startNewRecord(page, '景点')
  await fillRecordForm(page, { title: '写了一半的记录', note: '还没写完' })
  // 草稿防抖保存（800ms）
  await page.waitForTimeout(1200)
  await page.reload()

  await expect(page.locator('.adm-dialog-content, .adm-modal-content')).toContainText('写了一半的记录')
  await confirmDialog(page, '恢复')
  await expect(formInput(page, '活动名称')).toHaveValue('写了一半的记录')
  await expect(formInput(page, '我的感受')).toHaveValue('还没写完')
})

test('再记一次：沿用名称、类型、地点与标签', async ({ page }) => {
  await createRecord(page, '密室', { title: '古堡密室', location: '某某密室馆', tags: '恐怖', cost: '128' })
  await recordCard(page, '古堡密室').click()
  await page.getByRole('button', { name: /再记一次/ }).click()

  await expect(page.locator('.page-nav-bar__title')).toHaveText('再记一次')
  await expect(formInput(page, '活动名称')).toHaveValue('古堡密室')
  await expect(page.locator('.location-search input')).toHaveValue('某某密室馆')
  await expect(page.locator('.adm-list-item').filter({ hasText: '活动类型' })).toContainText('密室')
  // 标签后面跟着移除按钮「×」
  await expect(page.locator('.label-chip')).toHaveText([/^#恐怖/])
  // 花费属于那一次，留空
  await expect(formInput(page, '花费')).toHaveValue('')
})
