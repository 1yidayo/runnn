import { expect, test } from '@playwright/test'

test('AC-00-1: App 能正常啟動並顯示首頁（本機模式），可切換到跑步紀錄', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: /早安，跑者/ })).toBeVisible()
  await expect(page.getByText('本機模式')).toBeVisible()

  await page.getByRole('button', { name: '跑步紀錄' }).click()
  await expect(page.getByRole('heading', { name: /跑步紀錄/ })).toBeVisible()
})
