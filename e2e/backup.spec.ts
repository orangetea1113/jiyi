import { readFile } from 'node:fs/promises'
import { devices, expect, test, type Page } from '@playwright/test'
import { clearDemoData, createRecord, formInput, navigate, openApp, recordCard, saveForm, expectToast } from './helpers'

/** 准备一份数据：一条自定义类型的记录、一个想去 */
async function seed(page: Page) {
  await openApp(page)
  await clearDemoData(page)
  await navigate(page, '/types')
  await page.locator('.type-manage__empty').click()
  await page.locator('.type-editor input').first().fill('桌游')
  await page.locator('.type-editor .adm-button').filter({ hasText: '添加' }).click()
  await expect(page.locator('.adm-swipe-action').filter({ hasText: '桌游' })).toBeVisible()
  await navigate(page, '/')
  await createRecord(page, '桌游', { title: '剧本, "狼人杀"', cost: '66', companions: '小林', note: '=1+1\n第二行' })
  await navigate(page, '/wishes/new')
  await formInput(page, '想去哪儿').fill('想去的展')
  await saveForm(page)
  // 保存后会自己跳回清单，等它跳完再走，免得被这次跳转覆盖
  await expect(page).toHaveURL(/\/wishes$/)
  await expect(page.getByText('共 1 个想去的地方')).toBeVisible()
  await navigate(page, '/profile')
}

const listItem = (page: Page, text: string) => page.locator('.adm-list-item').filter({ hasText: text })

test('备份导出后在新设备导入：记录、想去清单、自定义类型都恢复', async ({ page, browser }) => {
  await seed(page)
  await expect(listItem(page, '数据导出')).toContainText('从未备份')

  const [download] = await Promise.all([page.waitForEvent('download'), listItem(page, '数据导出').click()])
  expect(download.suggestedFilename()).toMatch(/^ji-yi-export-\d{4}-\d{2}-\d{2}\.json$/)
  const file = await download.path()
  const backup = JSON.parse(await readFile(file, 'utf8'))
  expect(backup.activities).toHaveLength(1)
  expect(backup.wishes).toHaveLength(1)
  expect(backup.types.map((t: { label: string }) => t.label)).toEqual(['桌游'])
  await expect(listItem(page, '数据导出')).toContainText('今天')

  // 「新设备」：全新的浏览器上下文
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    baseURL: test.info().project.use.baseURL,
    locale: 'zh-CN',
    serviceWorkers: 'block',
  })
  const other = await context.newPage()
  await openApp(other, '/profile')
  await other.locator('input[type="file"]').setInputFiles(file)
  await expect(other.locator('.import-sheet__extra')).toContainText('1 条有效记录、1 个想去')
  await other.locator('.adm-action-sheet-button-item').filter({ hasText: '合并导入' }).click()
  await expectToast(other, '新增 1 条')

  await navigate(other, '/?view=all')
  await expect(recordCard(other, '剧本, "狼人杀"').locator('.record-card__type')).toContainText('桌游')
  await navigate(other, '/wishes')
  await expect(other.locator('.wish-card')).toContainText('想去的展')
  await context.close()
})

test('导出表格（CSV）：Excel 可读的格式，转义正确', async ({ page }) => {
  await seed(page)
  await listItem(page, '导出表格').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.adm-action-sheet-button-item').filter({ hasText: '全部记录' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^ji-yi-records-\d{4}-\d{2}-\d{2}\.csv$/)

  const bytes = await readFile(await download.path())
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]) // BOM
  const text = bytes.toString('utf8').slice(1)
  const [header, row] = text.split('\r\n')
  expect(header.split(',').slice(0, 4)).toEqual(['日期', '时间', '名称', '类型'])
  expect(row).toContain('"剧本, ""狼人杀"""') // 逗号与引号
  expect(row).toContain(',桌游,')
  expect(row).toContain(',66,')
  expect(row).toContain(`"'=1+1\n第二行"`) // 公式前缀与换行

  // CSV 不算备份
  await expect(listItem(page, '数据导出')).toContainText('从未备份')
})
