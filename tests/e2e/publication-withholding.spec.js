import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { mockApi } from './support/api-mock'

const here = dirname(fileURLToPath(import.meta.url))
const snapshot = JSON.parse(readFileSync(resolve(here, '../../public/data/NASDAQ-BPOP.json'), 'utf8'))
const baselineV4 = JSON.parse(readFileSync(resolve(here, '../../scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json'), 'utf8'))
const serveSnapshot = (page) => page.route('**/data/NASDAQ-BPOP.json', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(snapshot),
}))
const openBpop = (page) => page.goto('/#/stock/NASDAQ:BPOP/dcf')
const bodyHasOldValue = async (page) => (await page.locator('body').innerText()).includes('188.49')

test('BPOP withdraws the old value, trial seeds and charts but keeps the quote', async ({ page }) => {
  await mockApi(page)
  await serveSnapshot(page)
  await openBpop(page)
  await expect(page.getByTestId('withheld-issue')).toBeVisible({ timeout: 20000 })
  await expect(page.getByTestId('official-unavailable')).toContainText('发布前撤下')
  await expect(page.getByTestId('withheld-issue')).toContainText('银行控股公司')
  await expect(page.getByTestId('withheld-issue')).toContainText('BPOP-ROUTE-2026-12-29')
  await expect(page.getByTestId('withheld-issue').locator('a').first()).toHaveAttribute('href', /sec\.gov/)
  await expect(page.getByTestId('dcf-identity')).toContainText('POPULAR, INC.')
  await expect(page.getByTestId('dcf-reference-price')).toContainText('131.46')
  await expect(page.getByTestId('dcf-fair-value')).toHaveText('n/a')
  await expect(page.locator('.dcf__value--eps .edit-value__text')).toContainText('n/a')
  await expect(page.getByTestId('field-discount')).toHaveValue('')
  await expect(page.getByTestId('field-growth')).toHaveValue('')
  await expect(page.getByTestId('valuation-bridge-unavailable')).toBeVisible()
  await expect(page.getByTestId('earnings-cash-empty')).toBeVisible()
  await expect(page.getByTestId('margin-stress')).toHaveCount(0)
  await expect(page.getByTestId('reverse-growth')).toHaveCount(0)
  await expect(page.locator('#dcf-sensitivity')).toHaveCount(0)
  expect(await bodyHasOldValue(page)).toBe(false)
})

test('an old cached stock and chart cannot seed BPOP after refresh', async ({ page }) => {
  const state = await mockApi(page)
  let down = true
  await page.route('**/data/NASDAQ-BPOP.json', (route) => down
    ? route.fulfill({ status: 404, body: '{}' })
    : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }))
  await page.addInitScript(({ snapshot }) => {
    const now = Date.now()
    const put = (key, value) => localStorage.setItem('fv-cache:' + key, JSON.stringify({ v: value, t: now, ttl: 1 }))
    put('NASDAQ:BPOP:stock', { ...snapshot, exchange_: snapshot.exchange_, symbol: snapshot.symbol, _as_of: snapshot.as_of, _provider: 'snapshot' })
    put('NASDAQ:BPOP:financials', snapshot.financials)
    put('NASDAQ:BPOP:chart:eps_without_nri', [{ date: '2024-12-31', value: 12.3 }])
    put('NASDAQ:BPOP:chart:free_cash_flow_per_share', [{ date: '2024-12-31', value: 10.07 }])
  }, { snapshot })
  state.fail = true
  await openBpop(page)
  await expect(page.getByTestId('withheld-issue')).toBeVisible({ timeout: 20000 })
  await expect(page.getByTestId('dcf-reference-price')).toContainText('131.46')
  await expect(page.getByTestId('field-discount')).toHaveValue('')
  await expect(page.locator('.dcf__value--eps .edit-value__text')).toContainText('n/a')
  await expect(page.getByTestId('earnings-cash-empty')).toBeVisible()
  await expect(page.getByTestId('data-banner')).toContainText('离线快照')
  expect(await bodyHasOldValue(page)).toBe(false)

  state.fail = false
  down = false
  await page.getByTestId('data-banner').getByRole('button', { name: '重试' }).click()
  await expect(page.getByTestId('withheld-issue')).toBeVisible()
  await expect(page.getByTestId('field-discount')).toHaveValue('')
  await expect(page.locator('.dcf__value--eps .edit-value__text')).toContainText('n/a')
  await expect(page.getByTestId('earnings-cash-empty')).toBeVisible()
  expect(await bodyHasOldValue(page)).toBe(false)
})

test('a failed detail load then retry never resurrects the old amounts', async ({ page }) => {
  await mockApi(page)
  await serveSnapshot(page)
  let detailCalls = 0
  await page.route('**/data/valuation/*/NASDAQ-BPOP.json', (route) => {
    detailCalls++
    return detailCalls === 1 ? route.abort() : route.continue()
  })
  await openBpop(page)
  await expect(page.getByTestId('official-unavailable')).toContainText('暂时无法加载发布估值', { timeout: 20000 })
  await expect(page.getByTestId('dcf-reference-price')).toContainText('131.46')
  await expect(page.getByTestId('field-discount')).toHaveValue('')
  expect(await bodyHasOldValue(page)).toBe(false)
  await page.getByTestId('official-unavailable').getByRole('button', { name: '重试' }).click()
  await expect(page.getByTestId('withheld-issue')).toBeVisible({ timeout: 20000 })
  await expect(page.getByTestId('official-unavailable')).toContainText('发布前撤下')
  await expect(page.getByTestId('field-discount')).toHaveValue('')
  expect(await bodyHasOldValue(page)).toBe(false)
})

test('a fully manual trial still computes from user inputs on a withheld stock', async ({ page }) => {
  await mockApi(page)
  await serveSnapshot(page)
  await openBpop(page)
  await expect(page.getByTestId('withheld-issue')).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: /每股收益.*点击修改/ }).click()
  await page.getByRole('spinbutton', { name: '每股收益' }).fill('10')
  await page.getByRole('button', { name: '应用', exact: true }).click()
  await page.getByTestId('field-discount').fill('11')
  await page.getByTestId('field-discount').press('Tab')
  await page.getByTestId('field-growth').fill('5')
  await page.getByTestId('field-growth').press('Tab')
  await page.getByTestId('advanced-assumptions').locator('summary').click()
  await page.getByTestId('field-terminal-growth').fill('3')
  await page.getByTestId('field-terminal-growth').press('Tab')
  await page.getByTestId('field-growth-years').fill('5')
  await page.getByTestId('field-growth-years').press('Tab')
  await page.getByRole('spinbutton', { name: '第二阶段年数' }).fill('5')
  await page.getByRole('spinbutton', { name: '第二阶段年数' }).press('Tab')
  await expect(page.getByTestId('dcf-trial')).toBeVisible()
  await expect(page.getByTestId('dcf-fair-value')).not.toHaveText('n/a')
  await expect(page.getByTestId('dcf-fair-value')).toContainText('$')
  await expect(page.getByTestId('withheld-issue')).toBeVisible()
  expect(await bodyHasOldValue(page)).toBe(false)
})

test('a new client gates an older release body that still carries the old value', async ({ page }) => {
  await mockApi(page)
  await serveSnapshot(page)
  const oldRelease = 'c'.repeat(20)
  await page.route('**/data/valuation/meta.json', async (route) => {
    const response = await route.fetch()
    const meta = await response.json()
    await route.fulfill({ response, json: { ...meta, release: oldRelease } })
  })
  await page.route('**/data/valuation/' + oldRelease + '/NASDAQ-BPOP.json', (route) => route.fulfill({
    json: { release: oldRelease, entry: baselineV4.entries['NASDAQ:BPOP'] },
  }))
  await openBpop(page)
  await expect(page.getByTestId('withheld-issue')).toContainText('银行控股公司', { timeout: 20000 })
  await expect(page.getByTestId('official-unavailable')).toContainText('发布前撤下')
  await expect(page.getByTestId('field-discount')).toHaveValue('')
  await expect(page.getByTestId('dcf-fair-value')).toHaveText('n/a')
  expect(await bodyHasOldValue(page)).toBe(false)
})
