import { expect, test, type Page } from '@playwright/test'
import { clearDemoData, formInput, navigate, openApp, recordCard, saveForm, startNewRecord } from './helpers'

/** 类型专属字段：单选按钮（再点一次取消） */
const choice = (page: Page, group: string, label: string) =>
  page.getByRole('group', { name: group }).getByRole('button', { name: label, exact: true })

test.beforeEach(async ({ page }) => {
  await openApp(page)
  await clearDemoData(page)
})

test('演出：填写种类、卡司、座位，详情页显示，点卡司看相关记录，可搜索', async ({ page }) => {
  await startNewRecord(page, '演出')
  await formInput(page, '活动名称').fill('音乐剧《某某》')
  await choice(page, '演出种类', '音乐剧').click()
  await expect(choice(page, '演出种类', '音乐剧')).toHaveAttribute('aria-pressed', 'true')
  await formInput(page, '卡司').fill('演员甲，演员乙')
  await formInput(page, '座位').fill('一楼 5 排 12 座')
  await saveForm(page)
  await expect(page).toHaveURL(/\/$/)

  // 卡片摘要
  const card = recordCard(page, '音乐剧《某某》')
  await expect(card.locator('.record-card__summary')).toHaveText('音乐剧 · 演员甲、演员乙 · 一楼 5 排 12 座')

  await card.click()
  const extra = page.locator('.detail-extra')
  await expect(extra).toContainText('音乐剧')
  await expect(extra).toContainText('一楼 5 排 12 座')
  await extra.getByRole('button', { name: '演员乙' }).click()
  await expect(page.locator('.page-nav-bar__title')).toHaveText('🌟 演员乙')
  await expect(recordCard(page, '音乐剧《某某》')).toBeVisible()

  await navigate(page, '/search?q=演员甲')
  await expect(page.locator('.record-card__snippet')).toContainText('卡司：演员甲、演员乙')
})

test('剧本杀：凶手的结果说法不同；编辑中切换类型，字段保留到切回来，保存时只存当前类型', async ({ page }) => {
  await startNewRecord(page, '剧本杀')
  await formInput(page, '活动名称').fill('某本')
  await formInput(page, '我的角色').fill('管家')
  await expect(choice(page, '结果', '盘对了')).toBeVisible()
  await page.getByLabel('我是凶手').check()
  await choice(page, '结果', '藏住了').click()
  await formInput(page, '时长').fill('4.5')

  // 换成密室再换回来：剧本杀的内容还在
  await page.locator('.adm-list-item').filter({ hasText: '活动类型' }).click()
  await page.locator('.type-selector__item').filter({ hasText: '密室' }).click()
  await expect(page.getByRole('group', { name: '恐怖程度' })).toBeVisible()
  await choice(page, '恐怖程度', '微恐').click()
  await page.locator('.adm-list-item').filter({ hasText: '活动类型' }).click()
  await page.locator('.type-selector__item').filter({ hasText: '剧本杀' }).click()
  await expect(formInput(page, '我的角色')).toHaveValue('管家')
  await expect(formInput(page, '时长')).toHaveValue('4.5')
  await saveForm(page)

  await recordCard(page, '某本').click()
  const extra = page.locator('.detail-extra')
  await expect(extra).toContainText('管家 · 凶手')
  await expect(extra).toContainText('藏住了')
  await expect(extra).toContainText('4.5 小时')
  await expect(extra).not.toContainText('微恐')

  // 再点一次已选的结果可以取消
  await page.locator('.page-nav-bar__right').filter({ hasText: '编辑' }).click()
  await choice(page, '结果', '藏住了').click()
  await expect(choice(page, '结果', '藏住了')).toHaveAttribute('aria-pressed', 'false')
  await saveForm(page)
  await expect(page.locator('.detail-extra')).not.toContainText('藏住了')
})
