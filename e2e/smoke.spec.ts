import { expect, test } from '@playwright/test'

test('opens the dashboard in local mode and navigates to run history', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: /早安，跑者/ })).toBeVisible()
  await expect(page.getByText('本機模式')).toBeVisible()

  await page.getByRole('button', { name: '跑步紀錄' }).click()
  await expect(page.getByRole('heading', { name: /跑步紀錄/ })).toBeVisible()
})
