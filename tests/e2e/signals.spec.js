import { expect, test } from '@playwright/test'
import { mockApi } from './support/api-mock'

test('signals page renders the frozen 138-signal list from the production artifact', async ({ page }) => {
  await mockApi(page)
  await page.goto('/#/signals')
  await expect(page.getByRole('heading', { name: /V4\.3 双边际 10% 信号/ })).toBeVisible()
  await expect(page.locator('.signals__summary')).toContainText('138')
  await expect(page.locator('.signals__table tbody tr')).toHaveCount(138)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v4 点估计' })).toHaveCount(88)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v3 回退' })).toHaveCount(50)
  await expect(page).toHaveTitle(/V4\.3 双边际 10% 信号 · valueprobe/)
})
