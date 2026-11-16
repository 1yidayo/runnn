import { expect, test, type Page } from '@playwright/test'

// 完整資料流（本機模式）：瀏覽器 UI 操作 → 真實 GPS API（Playwright 模擬定位）→ 寫入 localStorage → 重新整理後讀回。
// 驗收條件見 docs/acceptance-criteria.md。

type StoredRun = { id: string; distance: number; duration: number; pace: string; route: [number, number][]; mood: string; note: string; visibility: string }
type StoredData = { runs: StoredRun[]; feed: { id: string }[] }

const readStorage = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('runnn-data') ?? 'null') as StoredData | null)

const nav = (page: Page, label: string) =>
  page.getByRole('navigation', { name: '主要導覽' }).getByRole('button', { name: new RegExp(`^${label}`) })

const metric = (page: Page, label: string) =>
  page.locator('.run-metrics > div').filter({ has: page.getByText(label, { exact: true }) }).locator('strong')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
})

test('AC-08-1 / AC-10-1 / AC-10-4: GPS 跑步完成後寫入資料，重新整理後仍存在', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 25.0, longitude: 121.5 })
  await page.clock.install()
  await page.reload()
  const before = await readStorage(page)
  expect(before?.runs).toHaveLength(5)

  await page.getByRole('button', { name: /開始今日訓練/ }).click()
  await expect(page.getByText('GPS 記錄中')).toBeVisible()

  // 起點（watchPosition 啟動時取得）→ 往北約 1.0008 km
  await context.setGeolocation({ latitude: 25.009, longitude: 121.5 })
  await expect(metric(page, '距離')).toHaveText('1.00km')
  await page.clock.runFor(300_000)
  await expect(metric(page, '時間')).toHaveText('00:05:00')
  await expect(metric(page, '平均配速')).toHaveText('5\'00"/km')

  await page.getByRole('button', { name: '完成跑步' }).click()
  const detail = page.locator('aside.run-detail')
  await expect(detail.getByRole('heading', { name: '跑步詳情' })).toBeVisible()
  await expect(detail.getByText('1.00 km')).toBeVisible()

  const after = await readStorage(page)
  expect(after?.runs).toHaveLength(6)
  expect(after?.runs[0]).toMatchObject({
    distance: 1,
    duration: 300,
    pace: '5\'00"',
    route: [[25.0, 121.5], [25.009, 121.5]],
    mood: '',
    note: '',
    visibility: 'friends',
  })

  await page.reload()
  await nav(page, '跑步紀錄').click()
  await expect(page.getByRole('heading', { name: /跑步紀錄/ })).toContainText('6')
  await expect(page.locator('.history-row').first()).toContainText('1.00 km')
  expect((await readStorage(page))?.runs[0].id).toBe(after?.runs[0].id)
})

test('AC-10-2: 0 秒就完成時不寫入任何紀錄', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await page.clock.install()
  await page.reload()

  await page.getByRole('button', { name: /開始今日訓練/ }).click()
  await page.getByRole('button', { name: '完成跑步' }).click()

  await expect(page.getByText('跑步時間太短，未儲存紀錄。')).toBeVisible()
  expect((await readStorage(page))?.runs).toHaveLength(5)
})

test('AC-15-1 / AC-05-2 / AC-05-3: 寫日誌、設為私人後分享被擋，重新整理後皆保留', async ({ page }) => {
  await page.reload()
  await nav(page, '跑步紀錄').click()
  await page.locator('.history-row').first().click()

  await page.getByRole('button', { name: /新增跑步日誌/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox').selectOption('完成挑戰')
  await dialog.getByRole('textbox').fill('E2E 心得')
  await dialog.getByRole('button', { name: /儲存日誌/ }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('combobox', { name: '公開範圍' }).selectOption('private')
  const feedBefore = (await readStorage(page))?.feed.length
  const alertMessage = new Promise<string>((resolve) => page.once('dialog', async (alert) => { resolve(alert.message()); await alert.dismiss() }))
  await page.getByRole('button', { name: /分享到好友動態/ }).click()
  expect(await alertMessage).toBe('這筆紀錄目前設為私人，請先調整公開範圍再分享。')

  const saved = await readStorage(page)
  expect(saved?.feed).toHaveLength(feedBefore ?? -1)
  expect(saved?.runs[0]).toMatchObject({ mood: '完成挑戰', note: 'E2E 心得', visibility: 'private' })

  await page.reload()
  await nav(page, '跑步紀錄').click()
  await expect(page.getByText('「E2E 心得」')).toBeVisible()
})
