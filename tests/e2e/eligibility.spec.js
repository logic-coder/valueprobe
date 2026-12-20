import { expect, test } from '@playwright/test'
import { mockApi, publishedEntry } from './support/api-mock'

const FAIR = '[data-testid="dcf-fair-value"]'

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('CMCSA keeps its estimate on the stock page but has no operable margin in list, compare or watchlist', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fv-watchlist', JSON.stringify(['NASDAQ:CMCSA', 'NASDAQ:MSFT']))
  })
  const cmsca = publishedEntry('NASDAQ:CMCSA')
  expect(cmsca.comparisonStatus).toBe('unit_unverified')
  expect(cmsca.value).toBe(83.86)
  await page.goto('/#/stock/NASDAQ:CMCSA/dcf')
  await expect(page.locator(FAIR)).toContainText('83.86', { timeout: 20000 })
  await expect(page.getByTestId('dcf-identity')).toContainText(cmsca.name)
  await expect(page.getByTestId('dcf-identity')).toContainText('NASDAQ:CMCSA · USD')
  await expect(page.locator('.ticker__name')).toHaveText(cmsca.name)
  await expect(page).toHaveTitle(cmsca.name + ' · valueprobe')
  await expect(page.getByTestId('comparison-note')).toContainText('单位')
  await expect(page.getByTestId('dcf-margin-of-safety')).toHaveCount(0)
  await expect(page.getByTestId('margin-stress')).toHaveCount(0)

  await page.goto('/#/compare?s=NASDAQ:CMCSA,NASDAQ:MSFT')
  const rows = page.locator('.cmp__table tbody tr')
  await expect(rows).toHaveCount(2)
  const cmscaRow = rows.filter({ hasText: 'NASDAQ:CMCSA' })
  const msftRow = rows.filter({ hasText: 'NASDAQ:MSFT' })
  await expect(cmscaRow).toContainText('83.86')
  await expect(cmscaRow).toContainText('n/a')
  await expect(cmscaRow.locator('td').nth(3)).toHaveText('n/a')
  await expect(cmscaRow.locator('.cmp__best')).toHaveCount(0)
  await expect(msftRow.locator('.cmp__best')).toHaveCount(1)
  await expect(msftRow.locator('td').nth(3)).not.toHaveText('n/a')

  await page.goto('/#/watchlist')
  const watchRows = page.locator('.wl__table tbody tr')
  await expect(watchRows).toHaveCount(2)
  const watchCmsca = watchRows.filter({ hasText: 'NASDAQ:CMCSA' })
  const watchMsft = watchRows.filter({ hasText: 'NASDAQ:MSFT' })
  await expect(watchCmsca).toContainText('83.86')
  await expect(watchCmsca).toContainText('n/a')
  await expect(watchMsft).toContainText(String(publishedEntry('NASDAQ:MSFT').marginOfSafety) + '%')
})

test('scenario-only H-share estimates stay out of the signal list and carry no default margin', async ({ page }) => {
  for (const symbol of ['HKSE:01109', 'HKSE:01211']) {
    const entry = publishedEntry(symbol)
    expect(entry.comparisonStatus).toBeUndefined()
    expect(entry.inputs.pointEstimateAllowed).toBe(false)
    await page.goto('/#/stock/' + symbol + '/dcf')
    await expect(page.locator(FAIR)).toContainText(entry.value.toFixed(2), { timeout: 20000 })
    await expect(page.getByTestId('dcf-identity')).toContainText(entry.name)
    await expect(page.getByTestId('dcf-identity')).toContainText(symbol + ' · ' + entry.inputs.currency)
    await expect(page.locator('.ticker__name')).toHaveText(entry.name)
    await expect(page).toHaveTitle(entry.name + ' · valueprobe')
    await expect(page.getByTestId('dcf-comparability')).toBeVisible()
    await expect(page.getByTestId('dcf-margin-of-safety')).toHaveCount(0)
  }
  await page.goto('/#/signals')
  await expect(page.locator('.signals__table tbody')).not.toContainText('HKSE:01109')
  await expect(page.locator('.signals__table tbody')).not.toContainText('HKSE:01211')
  await expect(page.locator('.signals__table tbody')).not.toContainText('NASDAQ:CMCSA')
})

test('MSFT keeps its default value when only the quote changes, and reset restores everything', async ({ page }) => {
  const msft = publishedEntry('NASDAQ:MSFT')
  expect(msft.value).toBe(228.55)
  await page.goto('/#/stock/NASDAQ:MSFT/dcf')
  await expect(page.locator(FAIR)).toContainText('228.55', { timeout: 20000 })
  await expect(page.getByTestId('dcf-margin-of-safety')).toContainText('-92.48')

  await page.getByRole('button', { name: /^参考报价/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('200')
  await page.keyboard.press('Enter')
  await expect(page.locator(FAIR)).toContainText('228.55')
  await expect(page.getByTestId('dcf-margin-of-safety')).toContainText('12.49')

  await page.getByTestId('field-growth').fill('10')
  await page.getByTestId('field-growth').press('Enter')
  await expect(page.getByTestId('dcf-trial-value')).toContainText('187.45')
  await expect(page.getByTestId('dcf-trial-margin-of-safety')).toContainText('-6.70')
  await expect(page.locator(FAIR)).toContainText('228.55')

  await page.locator('.q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item:has-text("恢复默认值")').click()
  await expect(page.locator(FAIR)).toContainText('228.55')
  await expect(page.getByTestId('dcf-margin-of-safety')).toContainText('-92.48')
  await expect(page.getByTestId('dcf-trial-value')).toHaveCount(0)

  await page.goto('/#/stock/SHSE:601398/dcf')
  await expect(page.locator(FAIR)).toContainText('10.72', { timeout: 20000 })
  await expect(page.getByTestId('dcf-margin-of-safety')).toBeVisible()
})
