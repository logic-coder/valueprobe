import { expect, test } from '@playwright/test'
import { mockApi, publishedEntry } from './support/api-mock'

const FAIR = '[data-testid="dcf-fair-value"]'

test.beforeEach(async ({ page }) => {
  await mockApi(page)
})

test('FUTU keeps its estimate on the stock page but has no operable margin in list, compare or watchlist', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fv-watchlist', JSON.stringify(['NASDAQ:FUTU', 'SHSE:601398']))
  })
  const futu = publishedEntry('NASDAQ:FUTU')
  expect(futu.comparisonStatus).toBe('unit_unverified')
  expect(Number.isFinite(futu.value)).toBe(true)
  const futuValue = futu.value.toFixed(2)
  await page.goto('/#/stock/NASDAQ:FUTU/dcf')
  await expect(page.locator(FAIR)).toContainText(futuValue, { timeout: 20000 })
  await expect(page.getByTestId('dcf-identity')).toContainText(futu.name)
  await expect(page.getByTestId('dcf-identity')).toContainText('NASDAQ:FUTU · USD')
  await expect(page.locator('.ticker__name')).toHaveText(futu.name)
  await expect(page).toHaveTitle(futu.name + ' · valueprobe')
  await expect(page.getByTestId('comparison-note')).toContainText('单位')
  await expect(page.getByTestId('dcf-margin-of-safety')).toHaveCount(0)
  await expect(page.getByTestId('margin-stress')).toHaveCount(0)

  await page.goto('/#/compare?s=NASDAQ:FUTU,SHSE:601398')
  const rows = page.locator('.cmp__table tbody tr')
  await expect(rows).toHaveCount(2)
  const futuRow = rows.filter({ hasText: 'NASDAQ:FUTU' })
  const peerRow = rows.filter({ hasText: 'SHSE:601398' })
  await expect(futuRow).toContainText(futuValue)
  await expect(futuRow).toContainText('n/a')
  await expect(futuRow.locator('td').nth(3)).toHaveText('n/a')
  await expect(futuRow.locator('.cmp__best')).toHaveCount(0)
  await expect(peerRow.locator('.cmp__best')).toHaveCount(1)
  await expect(peerRow.locator('td').nth(3)).not.toHaveText('n/a')

  await page.goto('/#/watchlist')
  const watchRows = page.locator('.wl__table tbody tr')
  await expect(watchRows).toHaveCount(2)
  const watchCmsca = watchRows.filter({ hasText: 'NASDAQ:FUTU' })
  const watchPeer = watchRows.filter({ hasText: 'SHSE:601398' })
  await expect(watchCmsca).toContainText(futuValue)
  await expect(watchCmsca).toContainText('n/a')
  await expect(watchPeer).toContainText(String(publishedEntry('SHSE:601398').marginOfSafety) + '%')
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
  await expect(page.locator('.signals__table tbody')).not.toContainText('NASDAQ:FUTU')
})

test('a comparable owner-earnings stock keeps its value through a quote edit and trial', async ({ page }) => {
  const entry = publishedEntry('NASDAQ:CMCSA')
  expect(Number.isFinite(entry.value)).toBe(true)
  expect(Number.isFinite(entry.marginOfSafety)).toBe(true)
  expect(entry.comparisonStatus).toBeUndefined()
  expect(entry.warnings).not.toContain('SHARE_BASIS_UNVERIFIED')
  const comparableValue = entry.value.toFixed(2)
  await page.goto('/#/stock/NASDAQ:CMCSA/dcf')
  await expect(page.locator(FAIR)).toContainText(comparableValue, { timeout: 20000 })
  await expect(page.getByTestId('comparison-note')).toHaveCount(0)
  await expect(page.getByTestId('dcf-margin-of-safety')).toBeVisible()

  await page.getByRole('button', { name: /^参考报价/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('200')
  await page.keyboard.press('Enter')
  await expect(page.locator(FAIR)).toContainText(comparableValue)
  await expect(page.getByTestId('dcf-margin-of-safety')).toBeVisible()

  await page.getByTestId('field-growth').fill('10')
  await page.getByTestId('field-growth').press('Enter')
  await expect(page.getByTestId('dcf-trial-value')).toContainText('$')
  await expect(page.getByTestId('dcf-trial-margin-of-safety')).toBeVisible()
  await expect(page.locator(FAIR)).toContainText(comparableValue)

  await page.locator('.q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item:has-text("恢复默认值")').click()
  await expect(page.locator(FAIR)).toContainText(comparableValue)
  await expect(page.getByTestId('comparison-note')).toHaveCount(0)
  await expect(page.getByTestId('dcf-margin-of-safety')).toBeVisible()
  await expect(page.getByTestId('dcf-trial-value')).toHaveCount(0)

  await page.goto('/#/stock/SHSE:601398/dcf')
  await expect(page.locator(FAIR)).toContainText('10.72', { timeout: 20000 })
  await expect(page.getByTestId('dcf-margin-of-safety')).toBeVisible()
})
