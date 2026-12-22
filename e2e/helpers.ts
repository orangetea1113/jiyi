import { expect, type Page } from '@playwright/test'

/**
 * 端到端测试的公共操作。
 * 选择器优先用用户可见的文字与角色；antd-mobile 的列表项、选择格子没有语义角色，用文字定位。
 */

/** 打开应用并等待数据加载完成 */
export async function openApp(page: Page, path = '/') {
  await page.goto(path)
  await expect(page.locator('.page-loading')).toHaveCount(0)
}

/** 站内跳转（不重新加载页面，保留应用状态与历史记录，返回按钮的行为与真实使用一致） */
export async function navigate(page: Page, path: string) {
  await page.evaluate((p) => {
    const idx = ((history.state as { idx?: number } | null)?.idx ?? 0) + 1
    history.pushState({ ...history.state, idx }, '', p)
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
  }, path)
  await expect(page.locator('.page-loading')).toHaveCount(0)
}

/** 清除首次打开时写入的示例数据，得到一个空的应用 */
export async function clearDemoData(page: Page) {
  await page.locator('.demo-notice__clear').click()
  await confirmDialog(page, '清除')
  await expect(page.locator('.demo-notice')).toHaveCount(0)
}

/** 点击 antd-mobile 对话框里的按钮 */
export async function confirmDialog(page: Page, buttonText: string) {
  await page.locator('.adm-dialog-button, .adm-modal-button').filter({ hasText: buttonText }).click()
}

/** 点击底部「记录」Tab，在弹层里选择类型 */
export async function startNewRecord(page: Page, typeLabel: string) {
  await page.locator('.adm-tab-bar-item').filter({ hasText: '记录' }).click()
  await page.locator('.type-selector__item').filter({ hasText: typeLabel }).first().click()
  await expect(page.locator('.page-nav-bar__title')).toHaveText('新建记录')
}

/** 表单中按左侧标题找到输入框 */
export const formInput = (page: Page, label: string) =>
  page.locator('.adm-list-item').filter({ hasText: label }).locator('input, textarea').first()

export interface RecordInput {
  title: string
  location?: string
  cost?: string
  companions?: string
  tags?: string
  note?: string
}

/** 在新建 / 编辑表单里填写字段 */
export async function fillRecordForm(page: Page, r: RecordInput) {
  await formInput(page, '活动名称').fill(r.title)
  if (r.location) await page.locator('.location-search input').fill(r.location)
  if (r.cost) await formInput(page, '花费').fill(r.cost)
  // 同行人 / 标签：输入后回车即成一项
  if (r.companions) {
    await formInput(page, '同行人').fill(r.companions)
    await formInput(page, '同行人').press('Enter')
  }
  if (r.tags) {
    await formInput(page, '标签').fill(r.tags)
    await formInput(page, '标签').press('Enter')
  }
  if (r.note) await formInput(page, '我的感受').fill(r.note)
}

/** 点击表单底部的保存按钮 */
export async function saveForm(page: Page) {
  await page.locator('.form-bottom .adm-button').first().click()
}

/** 新建一条记录并回到首页 */
export async function createRecord(page: Page, typeLabel: string, r: RecordInput) {
  await startNewRecord(page, typeLabel)
  await fillRecordForm(page, r)
  await saveForm(page)
  await expect(page).toHaveURL(/\/$/)
}

/** 首页「全部」视图中的记录卡片 */
export const recordCard = (page: Page, title: string) =>
  page.locator('.record-card').filter({ has: page.locator('.record-card__title', { hasText: title }) })

/**
 * 左滑删除：点击 SwipeAction 右侧的「删除」按钮。
 * 按钮在未滑开时位于屏幕外，按坐标点击会点到别的元素，所以直接派发 click 事件。
 */
export async function swipeDelete(page: Page, rowText: string) {
  await page
    .locator('.adm-swipe-action')
    .filter({ hasText: rowText })
    .locator('.adm-swipe-action-actions-right .adm-button')
    .filter({ hasText: '删除' })
    .dispatchEvent('click')
}

/** 断言出现了某条轻提示（前一条可能还没消失，按文字过滤） */
export async function expectToast(page: Page, text: string) {
  await expect(page.locator('.adm-toast-main').filter({ hasText: text }).first()).toBeVisible()
}
