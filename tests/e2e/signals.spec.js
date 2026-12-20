import { expect, test } from '@playwright/test'
import { mockApi } from './support/api-mock'

test('signals page renders the 52-signal V4.4 comparable list from the production artifact', async ({ page }) => {
  await mockApi(page)
  await page.goto('/#/signals')
  await expect(page.getByRole('heading', { name: /V4\.4 可比双边际 10% 信号/ })).toBeVisible()
  await expect(page.locator('.signals__summary')).toContainText('52')
  await expect(page.locator('.signals__summary')).toContainText('旧候选移除 86 条')
  await expect(page.locator('.signals__table tbody tr')).toHaveCount(52)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v4 可比点估计' })).toHaveCount(52)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v3 回退' })).toHaveCount(0)
  await expect(page.locator('.signals__table tbody tr').first()).toContainText('2026-12-11')
  await expect(page).toHaveTitle(/V4\.4 可比双边际 10% 信号 · valueprobe/)
  await expect(page.locator('.signals__table tbody tr').first().locator('a')).toHaveAttribute('href', /#\/stock\/[A-Z]+:[A-Z0-9.^-]+\/dcf/)
})
