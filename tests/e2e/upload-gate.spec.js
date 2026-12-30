import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockApi } from './support/api-mock'
import { PREVIEW_PORT } from '../../scripts/lib/ports.mjs'

// The deploy-only gate: runs in CI after `npm run build`, against the exact
// dist that is about to be uploaded, served under /valueprobe/ by vite preview.
// PW_DIST keeps the full PR suite on the dev server instead.
const BASE = 'http://127.0.0.1:' + PREVIEW_PORT + '/valueprobe/'
const DIST = process.env.UPLOAD_DIST || 'dist'
const STOCK = '/valueprobe/#/stock/SHSE:601398/dcf'

test.use({ baseURL: BASE })

test.beforeEach(async ({ page }) => {
  expect(process.env.PW_DIST, 'run npm run test:e2e:upload against a built dist').toBe('1')
  await mockApi(page)
})

// The expected number comes from the artifact this build emits, so a policy
// change does not need a spec edit.
function published () {
  const meta = JSON.parse(readFileSync(resolve(DIST, 'data/valuation/meta.json'), 'utf8'))
  const detail = JSON.parse(readFileSync(resolve(DIST, 'data/valuation', meta.release, 'SHSE-601398.json'), 'utf8'))
  expect(detail.release).toBe(meta.release)
  return { release: meta.release, value: Number(detail.entry.value), price: Number(detail.entry.price) }
}

test('boots from the production sub-path and renders the published value', async ({ page }) => {
  const requests = []
  page.on('request', (request) => requests.push(request.url()))

  await page.goto('/valueprobe/#/')
  await expect(page.getByTestId('home-hero')).toBeVisible({ timeout: 30000 })

  const expected = published()
  await page.goto(STOCK)
  await expect(page.getByTestId('dcf-fair-value')).toContainText(expected.value.toFixed(2), { timeout: 30000 })

  const pageUrl = new URL(page.url())
  expect(pageUrl.pathname).toBe('/valueprobe/')
  expect(pageUrl.hash).toBe('#/stock/SHSE:601398/dcf')

  const local = requests.filter((url) => url.startsWith(pageUrl.origin + '/'))
  expect(local.length).toBeGreaterThan(0)
  // Every same-origin asset sits under the base; nothing leaks to the site root.
  expect(local.filter((url) => !new URL(url).pathname.startsWith('/valueprobe/'))).toEqual([])
  expect(local.some((url) => /^\/valueprobe\/assets\/.+\.js$/.test(new URL(url).pathname))).toBe(true)
  // The static host has no /_api: the published build must not call one.
  expect(requests.filter((url) => url.startsWith(pageUrl.origin + '/_api/'))).toEqual([])
  // The rendered number was loaded from this build's own artifact.
  expect(local.some((url) => url.includes('/data/valuation/' + expected.release + '/SHSE-601398.json'))).toBe(true)
})

test('header search opens a US ticker', async ({ page }) => {
  await page.goto(STOCK)
  await expect(page.getByTestId('dcf-fair-value')).toContainText('¥', { timeout: 30000 })
  const input = page.getByRole('combobox', { name: '查询股票' })
  await input.fill('NASDAQ:AAPL')
  await input.press('Enter')
  await expect(page).toHaveURL(/#\/stock\/NASDAQ:AAPL\/dcf$/)
  await expect(page.getByRole('heading', { name: /苹果|Apple Inc\./ })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('AAPL · NASDAQ')).toBeVisible()
  await expect(page.getByTestId('dcf-fair-value')).toContainText('$', { timeout: 30000 })
})

test('a late policy release reseeds the untouched calculator defaults', async ({ page }) => {
  const expected = published()
  await page.route('**/data/valuation/' + expected.release + '/SHSE-601398.json', async route => {
    await new Promise(resolve => setTimeout(resolve, 500))
    await route.continue()
  })
  await page.goto(STOCK)
  await expect(page.getByTestId('dcf-fair-value')).toContainText(expected.value.toFixed(2), { timeout: 30000 })
  await expect(page.getByRole('button', { name: /^参考报价/ })).toContainText(expected.price.toFixed(2))
  await expect(page.getByTestId('margin-stress')).toBeVisible()
})

test('industry trials stay out of published margins and highlighting', async ({ page }) => {
  await page.route('**/data/NYSE-PSX.json', route => route.continue())
  await page.addInitScript(() => localStorage.setItem('fv-watchlist', JSON.stringify(['NYSE:PSX'])))
  await page.goto('/valueprobe/#/watchlist')
  const watched = page.locator('.wl__table tbody tr').filter({ hasText: 'NYSE:PSX' })
  await expect(watched).toContainText('仅试算')
  await expect(watched.getByRole('cell', { name: 'n/a', exact: true }).first()).toBeVisible()
  await page.goto('/valueprobe/#/compare?s=NYSE:PSX,SHSE:601398')
  const psx = page.locator('.cmp__table tbody tr').filter({ hasText: 'NYSE:PSX' })
  await expect(psx).toContainText('仅试算')
  await expect(psx.locator('.cmp__best')).toHaveCount(0)
  await expect(psx.getByRole('cell', { name: 'n/a', exact: true }).first()).toBeVisible()
  await psx.getByRole('link').click()
  await expect(page.getByTestId('official-unavailable')).toContainText('仅供试算')
  await expect(page.getByTestId('reverse-growth')).toHaveCount(0)
  await expect(page.getByTestId('dcf-fair-value')).toContainText('n/a')
  await expect(page.getByTestId('margin-stress')).toHaveCount(0)
  await page.getByRole('button', { name: '开始试算', exact: true }).click()
  await expect(page.getByTestId('dcf-fair-value')).toContainText('$')
  await expect(page.getByTestId('value-title')).toContainText('试算')
})

test('refused units never leak an automatic trial value', async ({ page }) => {
  for (const symbol of ['NYSE:PKX', 'NYSE:SBS']) {
    await page.goto('/valueprobe/#/stock/' + symbol + '/dcf')
    await expect(page.getByTestId('official-unavailable')).toContainText('暂无公开估值', { timeout: 30000 })
    await expect(page.getByTestId('dcf-fair-value')).toHaveText('n/a')
    await expect(page.getByTestId('dcf-margin-of-safety')).toHaveText('n/a')
    await expect(page.getByTestId('reverse-growth')).toHaveCount(0)
    await expect(page.getByTestId('margin-stress')).toHaveCount(0)
    const chart = page.getByTestId('financial-chart')
    await expect(chart.locator('canvas')).toHaveCount(0)
    if (await chart.count()) {
      await expect(chart).toHaveAttribute('data-unit-state', 'unreconciled')
      await expect(chart).toContainText('暂不展示')
      await expect(chart.getByTestId('valuation-bridge')).toHaveCount(0)
      await expect(chart.getByTestId('earnings-cash')).toHaveCount(0)
    }
    await page.getByRole('button', { name: /每股收益.*点击修改/ }).click()
    await expect(page.getByRole('spinbutton', { name: '每股收益' })).toHaveValue('')
    await page.keyboard.press('Escape')
  }
})

test('non-unit refusals keep verified inputs for an explicit trial', async ({ page }) => {
  // Current V4_NO_POSITIVE_VALUE refusal with verified positive EPS (AEIS became valued).
  await page.goto('/valueprobe/#/stock/NYSE:AA/dcf')
  await expect(page.getByTestId('official-unavailable')).toContainText('暂无公开估值', { timeout: 30000 })
  await expect(page.getByTestId('dcf-fair-value')).toHaveText('n/a')
  await page.getByRole('button', { name: /每股收益.*点击修改/ }).click()
  const eps = page.getByRole('spinbutton', { name: '每股收益' })
  await expect(eps).not.toHaveValue('')
  const original = Number(await eps.inputValue())
  expect(original).toBeGreaterThan(0)
  await eps.fill(String(original + 0.1))
  await page.getByRole('button', { name: '应用', exact: true }).click()
  await expect(page.getByTestId('dcf-trial')).toBeVisible()
  await expect(page.getByTestId('dcf-trial').getByTestId('dcf-fair-value')).not.toHaveText('n/a')
})

test('the stock page has no serious axe violations', async ({ page }) => {
  await page.goto(STOCK)
  await expect(page.getByTestId('dcf-fair-value')).toContainText('¥', { timeout: 30000 })
  await page.waitForTimeout(800)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const bad = violations.filter((item) => ['serious', 'critical'].includes(item.impact))
  expect(bad.map((item) => item.id + ' ' + (item.nodes[0]?.target || []).join(' '))).toEqual([])
})

test('the built v4 batch explains the direct-add discount rate for the JPM record', async ({ page }) => {
  const meta = JSON.parse(readFileSync(resolve(DIST, 'data/valuation/meta.json'), 'utf8'))
  expect(meta.policyVersion).toBe('v4')
  const detail = JSON.parse(readFileSync(resolve(DIST, 'data/valuation', meta.release, 'NYSE-JPM.json'), 'utf8'))
  const publishedRate = Number(detail.entry.inputs.discountRate)
  await page.goto('/valueprobe/#/stock/NYSE:JPM/dcf')
  await expect(page.getByTestId('dcf-fair-value')).not.toHaveText('n/a', { timeout: 30000 })
  await page.getByTestId('advanced-assumptions').locator('summary').click()
  const field = page.getByTestId('field-discount')
  await expect(field).toBeVisible()
  expect(Number(await field.inputValue())).toBeCloseTo(publishedRate, 4)
  await page.locator('.dcf__field-label .a-popover', { hasText: '要求回报率' }).first().dispatchEvent('pointerenter', { pointerType: 'mouse' })
  const card = page.locator('.a-popover__card').first()
  await expect(card).toContainText('直接加 6 个百分点，不向上取整')
  await expect(card).toContainText('不低于 10%，不高于 30%')
})

test('the built screening page matches its selected signal artifact', async ({ page }) => {
  const meta = JSON.parse(readFileSync(resolve(DIST, 'data/valuation/meta.json'), 'utf8'))
  const signals = JSON.parse(readFileSync(resolve(DIST, 'data/valuation', meta.release, 'signals.json'), 'utf8'))
  await page.goto('/valueprobe/#/signals')
  if (signals.state === 'paused') {
    const referenceRows = signals.lastQualified.rows.length
    await expect(page.getByRole('heading', { name: '筛选已暂停', exact: true })).toBeVisible({ timeout: 30000 })
    await expect(page.locator('.signals__paused')).toContainText('当前筛选为 0 条')
    await expect(page.locator('.signals__summary')).toContainText('按当前批次重算的 V4.4 参考 ' + referenceRows + ' 条')
    await expect(page.locator('.signals__note', { hasText: '按当前批次重算的参考条目' })).toContainText('下方 ' + referenceRows + ' 条')
    await expect(page.locator('.signals__table tbody tr')).toHaveCount(referenceRows)
  } else {
    await expect(page.getByRole('heading', { name: 'V4.4 可比双边际 10% 信号', exact: true })).toBeVisible({ timeout: 30000 })
    await expect(page.locator('.signals__summary')).toContainText('当前规则 ' + signals.rows.length + ' 条')
    await expect(page.locator('.signals__table tbody tr')).toHaveCount(signals.rows.length)
  }
})

test('the built dist removes withheld trial seeds and the old BPOP value', async ({ page }) => {
  const snapshotResponse = await page.request.get(BASE + 'data/NASDAQ-BPOP.json')
  expect(snapshotResponse.ok()).toBe(true)
  const snapshot = await snapshotResponse.json()
  expect(snapshot.price).toBeTruthy()
  expect(snapshot.ttm_eps).toBeUndefined()
  expect(snapshot.tangible_book).toBeUndefined()
  expect(snapshot.financials).toBeUndefined()
  expect(snapshot.publicationWithheld).toMatchObject({ issueId: 'BPOP-ROUTE-2026-12-29' })
  const meta = await (await page.request.get(BASE + 'data/valuation/meta.json')).json()
  const detail = await (await page.request.get(BASE + 'data/valuation/' + meta.release + '/NASDAQ-BPOP.json')).json()
  expect(detail.entry).toMatchObject({
    status: 'refused', value: null, marginOfSafety: null,
    withheld: { issueId: 'BPOP-ROUTE-2026-12-29' },
  })
  expect(detail.entry.inputs.eps).toBeUndefined()
  expect(detail.entry.inputs.tangibleBook).toBeUndefined()
  await page.route('**/data/NASDAQ-BPOP.json', (route) => route.fulfill({ json: snapshot }))
  await page.goto('/valueprobe/#/stock/NASDAQ:BPOP/dcf')
  await expect(page.getByTestId('withheld-issue')).toContainText('银行控股公司', { timeout: 30000 })
  await expect(page.getByTestId('dcf-fair-value')).toHaveText('n/a')
  await expect(page.getByTestId('field-discount')).toHaveValue('')
  expect(await page.locator('body').innerText()).not.toContain('188.49')
})
