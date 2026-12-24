import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { navigate, openApp } from './helpers'

/**
 * 无障碍自动检查（axe-core）：WCAG 2.1 A/AA 规则 + 最佳实践（地标、标题等），浅色、深色两种主题。
 * 只能发现可自动判断的问题（对比度、名称、标签、结构）；键盘操作见 record / wishlist 等用例里的流程。
 */

async function violations(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    // antd-mobile 输入框内部的清除按钮是带 aria-label 的 div（组件库问题，无法从外部加 role）；
    // 不影响使用：键盘用户可以直接删除文字
    .exclude('.adm-input-clear')
    .analyze()
  return result.violations.map((v) => ({
    rule: v.id,
    help: v.help,
    nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(' ')}  ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`),
  }))
}

async function expectNoViolations(page: Page, name: string) {
  // 等页面上的过渡动画结束（淡入中的元素会被误判为对比度不足）
  await page.waitForTimeout(400)
  const found = await violations(page)
  expect(found, `${name} 存在无障碍问题：\n${JSON.stringify(found, null, 2)}`).toEqual([])
}

const PAGES: [string, string][] = [
  ['时间线', '/'],
  ['足迹', '/map'],
  ['我的', '/profile'],
  ['全部记录', '/activities'],
  ['搜索', '/search?q=展'],
  ['新建记录', '/activities/new?type=exhibition'],
  ['新建演出（类型字段）', '/activities/new?type=performance'],
  ['新建剧本杀（类型字段）', '/activities/new?type=script_kill'],
  ['演出详情（类型字段）', '/activities/mock-012'],
  ['想去清单', '/wishes'],
  ['添加想去', '/wishes/new'],
  ['活动类型', '/types'],
  ['年度回顾', `/review?year=${new Date().getFullYear()}`],
  ['隐私政策', '/privacy'],
]

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme === 'light' ? '浅色' : '深色'}模式`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('ji-yi-theme', t), theme)
      await openApp(page)
      await expect(page.locator('html')).toHaveAttribute('data-prefers-color-scheme', theme)
    })

    test('各页面没有可自动发现的无障碍问题', async ({ page }) => {
      test.setTimeout(90_000)
      for (const [name, path] of PAGES) {
        await navigate(page, path)
        await expect(page.locator('.page-loading')).toHaveCount(0)
        await expectNoViolations(page, name)
      }

      // 详情页（含照片）
      await navigate(page, '/activities')
      await page.locator('.record-card').first().click()
      await expect(page).toHaveURL(/\/activities\/[^/]+$/)
      await expectNoViolations(page, '记录详情')
    })

    test('弹层没有可自动发现的无障碍问题', async ({ page }) => {
      await page.getByRole('tab', { name: '记录' }).or(page.locator('.adm-tab-bar-item', { hasText: '记录' })).first().click()
      await expect(page.locator('.type-selector__item').first()).toBeVisible()
      await expectNoViolations(page, '类型选择弹层')
    })
  })
}

test('键盘可以完成浏览：Tab 到记录卡片，回车进入详情，返回按钮可用', async ({ page }) => {
  await openApp(page)
  await navigate(page, '/activities')
  const card = page.locator('.record-card').first()
  const title = (await card.locator('.record-card__title').textContent()) ?? ''
  await card.focus()
  await expect(card).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.detail-info__title')).toHaveText(title)

  await page.getByRole('button', { name: '返回' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/activities$/)
})

test('键盘切换类型筛选', async ({ page }) => {
  await openApp(page)
  const pill = page.getByRole('button', { name: /展览/ }).first()
  await pill.focus()
  await page.keyboard.press('Enter')
  await expect(pill).toHaveAttribute('aria-pressed', 'true')
})

test('可点击的列表行是按钮：读屏名称带上标题与右侧信息，键盘回车可用', async ({ page }) => {
  await openApp(page, '/activities/new?type=exhibition')

  // 表单：活动时间（名称含行首标题），回车打开时间选择器
  const time = page.getByRole('button', { name: /^活动时间 \d{4}年/ })
  await time.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.adm-picker')).toBeVisible()
  await page.locator('.adm-picker-header-button').filter({ hasText: '取消' }).click()

  // 活动类型：右侧当前类型作为描述
  const type = page.getByRole('button', { name: '活动类型', exact: true })
  await expect(type).toHaveAccessibleDescription(/展览/)
  await type.focus()
  await page.keyboard.press(' ')
  await expect(page.locator('.type-selector__item').first()).toBeVisible()
  await page.keyboard.press('Escape')

  // 「我的」页菜单：Tab 可达，回车跳转
  await navigate(page, '/profile')
  const wishes = page.getByRole('button', { name: '🔖 想去清单' })
  await expect(wishes).toHaveAccessibleDescription(/\d/)
  await wishes.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/wishes$/)
})
