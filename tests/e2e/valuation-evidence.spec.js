import { expect, test } from '@playwright/test'
import { mockApi, snapshotFixture, indicatorFixture, financialFixture, publishedSnapshot, publishedEntry } from './support/api-mock.js'

const DCF = '/#/stock/SHSE:601398/dcf'
const ICBC = publishedEntry('SHSE:601398')
const ICBC_VALUE = ICBC.value.toFixed(2)
const ICBC_PRICE = '¥ ' + ICBC.price.toFixed(2)
const ICBC_MARGIN = ICBC.marginOfSafety.toFixed(2) + '%'

async function openDcf (page) {
  await mockApi(page)
  await page.goto(DCF)
  await expect(page.getByTestId('dcf-fair-value')).toContainText('10.72', { timeout: 30000 })
}

async function chartResponse (history) {
  return JSON.stringify({ ...snapshotFixture, history, financials: financialFixture })
}

function mutatedHistory (mutate) {
  const history = JSON.parse(JSON.stringify(indicatorFixture))
  mutate(history)
  return history
}

test('the default mobile page puts identity, margin and stress beside the charts without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDcf(page)
  await expect(page.getByTestId('bridge-price')).toBeVisible({ timeout: 30000 })

  const identity = page.getByTestId('dcf-identity')
  await expect(identity).toContainText('工商银行')
  await expect(identity).toContainText('SHSE:601398 · CNY')
  await expect(page.getByTestId('dcf-quote-date')).toHaveText('报价日期 ' + publishedSnapshot('SHSE:601398').quote_as_of)
  await expect(page.getByTestId('dcf-reference-price')).toHaveAttribute('data-state', 'available')
  await expect(page.getByTestId('dcf-reference-price')).toHaveText(ICBC_PRICE)
  await expect(page.getByTestId('dcf-fair-value')).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('dcf-margin-of-safety')).toContainText(ICBC_MARGIN)
  await expect(page.getByTestId('reverse-growth')).toHaveText(/\d+(?:\.\d+)?%–\d+(?:\.\d+)?%/)
  await expect(page.getByTestId('reverse-growth')).toContainText('¥')
  const conservativeMargin = (await page.getByTestId('conservative-margin').innerText()).trim()
  expect(conservativeMargin).toMatch(/^\d+\.\d{2}%$/)
  await expect(page.getByTestId('conservative-margin')).toHaveText(conservativeMargin)
  await expect(page.getByTestId('conservative-rule')).toHaveText('盈利计80%；要求回报率 10→11%；有形账面价值不变。')
  await expect(page.getByTestId('conservative-crossing')).toHaveText(`安全边际 ${ICBC_MARGIN} → ${conservativeMargin}，仍在 0 以上。`)

  // The first screen at 390 by 844 still contains all four answers.
  for (const id of ['dcf-identity', 'reverse-growth', 'conservative-crossing']) {
    const box = await page.getByTestId(id).boundingBox()
    expect(box.y + box.height).toBeLessThanOrEqual(844)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  const bridge = page.getByTestId('valuation-bridge')
  const bridgeLabel = await bridge.getByRole('img').getAttribute('aria-label')
  expect(bridgeLabel).toContain('参考价 ' + ICBC_PRICE)
  expect(bridgeLabel).toContain('默认值 ¥ ' + ICBC_VALUE)
  expect(bridgeLabel).toContain('生意只值八成')
  expect(bridgeLabel).toContain('更高')
  await expect(bridge.getByTestId('bridge-price')).toContainText(ICBC_PRICE)
  await expect(bridge.getByTestId('bridge-default')).toContainText('¥ ' + ICBC_VALUE)
  await expect(bridge.getByTestId('bridge-stress1')).toContainText('¥ 9.95')
  await expect(bridge.getByTestId('bridge-stress2')).toContainText('¥ 9.57')
  await expect(bridge.getByTestId('valuation-bridge-table')).not.toBeVisible()

  const cash = page.getByTestId('earnings-cash')
  await expect(cash.getByRole('img')).toBeVisible({ timeout: 30000 })
  await expect(cash.getByRole('img')).toHaveAttribute('aria-label', /2016–2025 年，单位 CNY／股/)
  for (const text of ['实线圆点是来源披露的每股盈利', '虚线方点是来源提供的每股现金', '零线为实线']) {
    await expect(cash.getByRole('img')).toHaveAttribute('aria-label', new RegExp(text))
  }
  await expect(cash.getByTestId('earnings-cash-table')).not.toBeVisible()

  // Native details expose the same numbers to keyboard users.
  const summaries = page.getByTestId('financial-chart').locator('summary')
  await summaries.nth(0).focus()
  await page.keyboard.press('Enter')
  await expect(bridge.getByTestId('valuation-bridge-table')).toBeVisible()
  await expect(bridge.getByTestId('valuation-bridge-table')).toContainText('¥ 9.57')
  await summaries.nth(1).focus()
  await page.keyboard.press('Space')
  const table = cash.getByTestId('earnings-cash-table')
  await expect(table).toBeVisible()
  const latest = table.locator('tbody tr').filter({ hasText: '2025' })
  await expect(latest).toContainText('5.03')
  await expect(latest).toContainText('+4.03')
  await expect(latest).toContainText('现金高于盈利超过一倍')
})

test('trial, a quote on the zero line and a cleared quote each explain the chart state', async ({ page }) => {
  await openDcf(page)
  await expect(page.getByTestId('bridge-price')).toBeVisible({ timeout: 30000 })
  const cashImage = page.getByTestId('earnings-cash').getByRole('img')
  await expect(cashImage).toBeVisible({ timeout: 30000 })

  await page.locator('.input-section').first().fill('12')
  await expect(page.getByTestId('dcf-trial')).toBeVisible()
  await expect(page.getByTestId('trial-title')).toHaveText('我的试算')
  const trialDifference = page.getByTestId('trial-difference')
  await expect(trialDifference).toContainText('较默认')
  await expect(trialDifference).toContainText(/较默认 [+−]¥ \d+\.\d{2}（[+−]\d+\.\d{2}%）/)
  await expect(trialDifference).not.toContainText('¥ 0.00')
  await expect(page.getByTestId('valuation-bridge-unavailable')).toContainText('试算生效')
  await expect(page.getByTestId('bridge-price')).toHaveCount(0)
  await expect(cashImage).toBeVisible()

  await page.locator('.q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item:has-text("恢复默认值")').click()
  await expect(page.getByTestId('bridge-price')).toBeVisible({ timeout: 30000 })
  await expect(page.getByTestId('trial-difference')).toHaveCount(0)

  // A working price of 10 leaves the default above zero and the stricter case below zero.
  const header = page.getByRole('button', { name: /^参考报价/ })
  await header.click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('10')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('dcf-reference-price')).toHaveText('¥ 10.00')
  await expect(page.getByTestId('conservative-crossing')).toContainText('越过 0')
  await expect(page.getByTestId('conservative-rule')).toContainText('盈利计80%')
  await expect(page.getByTestId('bridge-default')).toContainText('¥ 10.72')
  await expect(page.getByTestId('bridge-stress2')).toContainText('-4.49%')

  await page.getByRole('button', { name: /^参考报价 ¥ ?10\.00/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('dcf-reference-price')).toHaveAttribute('data-state', 'missing')
  await expect(page.getByTestId('dcf-reference-price')).toHaveText('—')
  await expect(page.getByTestId('reverse-growth')).toContainText('缺少参考报价')
  await expect(page.getByTestId('reverse-growth')).toContainText('原币（CNY）')
  await expect(page.getByTestId('dcf-fair-value')).toContainText('10.72')
  await expect(page.getByTestId('valuation-bridge-unavailable')).toBeVisible()
  await expect(page.getByTestId('bridge-price')).toHaveCount(0)
  await expect(cashImage).toBeVisible()
})

test('chart request failure leaves the valuation usable and retry restores both series', async ({ page }) => {
  const state = await mockApi(page)
  // In dev the bundled snapshot is the spare: without this the missing series
  // falls through to the live provider instead of reaching the error state.
  state.down.add('eastmoney')
  let withhold = true
  let calls = 0
  await page.route('**/data/SHSE-601398.json', async (route) => {
    calls += 1
    if (calls === 1 || !withhold) return route.fallback()
    const history = mutatedHistory((value) => {
      delete value.eps_without_nri
      delete value.free_cash_flow_per_share
    })
    return route.fulfill({ status: 200, contentType: 'application/json', body: await chartResponse(history) })
  })
  await page.goto(DCF)
  await expect(page.getByTestId('dcf-fair-value')).toContainText('10.72', { timeout: 30000 })
  await expect(page.getByTestId('bridge-price')).toBeVisible({ timeout: 30000 })
  const cash = page.getByTestId('earnings-cash')
  await expect(cash.getByRole('alert')).toContainText('年度每股数据暂时无法取得')
  await expect(cash.getByRole('img')).toHaveCount(0)
  await expect(page.getByTestId('dcf-margin-of-safety')).toContainText(ICBC_MARGIN)

  withhold = false
  await cash.getByRole('button', { name: '重试图表数据' }).click()
  await expect(cash.getByRole('img')).toBeVisible({ timeout: 30000 })
  await expect(cash.getByRole('alert')).toHaveCount(0)
  await expect(cash.locator('.earnings-cash__line--eps')).toHaveCount(1)
  await expect(cash.locator('.earnings-cash__line--cash')).toHaveCount(1)
})

test('a partial chart response warns, shows the series it has, and retry fills the gap', async ({ page }) => {
  await mockApi(page)
  let withholdCash = true
  let calls = 0
  await page.route('**/data/SHSE-601398.json', async (route) => {
    calls += 1
    if (calls === 1 || !withholdCash) return route.fallback()
    const history = mutatedHistory((value) => { delete value.free_cash_flow_per_share })
    return route.fulfill({ status: 200, contentType: 'application/json', body: await chartResponse(history) })
  })
  await page.goto(DCF)
  await expect(page.getByTestId('dcf-fair-value')).toContainText('10.72', { timeout: 30000 })
  const cash = page.getByTestId('earnings-cash')
  await expect(cash.getByRole('img')).toBeVisible({ timeout: 30000 })
  await expect(cash.getByRole('status')).toContainText('缺失处保持空白，可以重试')
  await expect(cash.locator('.earnings-cash__line--eps')).toHaveCount(1)
  await expect(cash.locator('.earnings-cash__line--cash')).toHaveCount(0)

  withholdCash = false
  await cash.getByRole('button', { name: '重试图表数据' }).click()
  await expect(cash.locator('.earnings-cash__line--cash')).toHaveCount(1, { timeout: 30000 })
  await expect(cash.getByRole('status')).toHaveCount(0)
  await expect(cash.getByRole('button', { name: '重试图表数据' })).toHaveCount(0)
})

test('a missing interior earnings year breaks the line instead of joining across it', async ({ page }) => {
  await mockApi(page)
  let calls = 0
  await page.route('**/data/SHSE-601398.json', async (route) => {
    calls += 1
    if (calls === 1) return route.fallback()
    const history = mutatedHistory((value) => {
      value.eps_without_nri.data = value.eps_without_nri.data.filter(([date]) => date !== '2021-12')
    })
    return route.fulfill({ status: 200, contentType: 'application/json', body: await chartResponse(history) })
  })
  await page.goto(DCF)
  await expect(page.getByTestId('dcf-fair-value')).toContainText('10.72', { timeout: 30000 })
  const cash = page.getByTestId('earnings-cash')
  await expect(cash.getByRole('img')).toBeVisible({ timeout: 30000 })
  await expect(cash.locator('.earnings-cash__line--eps')).toHaveCount(2)
  await expect(cash.locator('.earnings-cash__line--cash')).toHaveCount(1)
  await cash.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect(cash.getByTestId('earnings-cash-table')).toContainText('缺每股盈利（来源披露）')
})

// Published provider payloads, not a hand-written chart fixture: each has a different
// EPS/cash calculation. The visible and accessible definitions must not collapse them.
const basisCases = [
  { symbol: 'HKSE:00175', basis: 'invest', eps: /优先稀释每股盈利，缺失时用基本每股盈利/, cash: /经营现金流净额加上为负的投资现金流净额/, absent: /加权平均稀释股数/, missingCash: false },
  { symbol: 'SHSE:600028', basis: 'fcff', eps: /优先扣除非经常性损益后的基本每股盈利/, cash: /FCFF_BACK.*归母净利润与基本每股盈利推算的股本/, absent: /优先稀释每股盈利/, missingCash: false },
  { symbol: 'SHSE:600036', basis: 'ocf', eps: /优先扣除非经常性损益后的基本每股盈利/, cash: /只确认了经营现金流口径/, absent: /FCFF_BACK|加权平均稀释股数/, missingCash: true },
  { symbol: 'NASDAQ:AAPL', basis: null, eps: /美国 SEC 财报披露的每股盈利.*不保证剔除/, cash: /经拆股调整的股数/, absent: /优先扣除非经常性损益/, missingCash: false },
]
for (const item of basisCases) {
  test(`${item.symbol} chart definitions match its stored source basis`, async ({ page }) => {
    const snapshot = publishedSnapshot(item.symbol)
    expect(snapshot.cashflow_basis ?? null).toBe(item.basis)
    await mockApi(page)
    await page.route('**/data/' + item.symbol.replace(':', '-') + '.json', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }))
    await page.goto('/#/stock/' + item.symbol + '/dcf')
    await expect(page.getByTestId('dcf-fair-value')).toBeVisible({ timeout: 30000 })
    const chart = page.getByTestId('earnings-cash')
    await expect(chart.getByRole('img')).toBeVisible({ timeout: 30000 })

    await expect(chart.locator('.earnings-cash__legend')).toContainText('来源披露的每股盈利')
    await expect(chart.locator('.earnings-cash__legend')).toContainText('来源提供的每股现金')
    const image = chart.getByRole('img')
    await expect(image).toHaveAttribute('aria-label', /来源披露的每股盈利.*来源提供的每股现金/)
    await expect(image).not.toHaveAttribute('aria-label', /扣非|自由现金流/)
    await expect(chart.locator('.earnings-cash__line--eps')).toHaveCount(1)
    await expect(chart.locator('.earnings-cash__line--cash')).toHaveCount(item.missingCash ? 0 : 1)
    // The OCF source intentionally has no cash series. Depending on whether that
    // absence returns empty history or falls through as an unavailable indicator,
    // the chart may say missing or partial/retry. Either must leave the series blank.
    if (item.missingCash) await expect(chart.getByRole('status')).toContainText(/年度每股现金序列暂无数据|只返回了一部分年度每股数据/)

    await chart.locator('summary').click()
    const definitions = chart.locator('.earnings-cash__definitions')
    await expect(definitions).toBeVisible()
    await expect(definitions).toContainText(item.eps)
    await expect(definitions).toContainText(item.cash)
    await expect(definitions).not.toContainText(item.absent)
    await expect(definitions).toContainText('两条序列的利润和股数口径可能不同')
  })
}

test('LOAR excludes the pre-IPO common-unit EPS from its common-share chart', async ({ page }) => {
  const snapshot = publishedSnapshot('NYSE:LOAR')
  expect(snapshot.financials.annual.find((row) => row.date === '2023-12').eps_without_nri).toBeNull()
  expect(snapshot.history.eps_without_nri.some(([date]) => date === '2023-12')).toBe(false)
  await mockApi(page)
  await page.route('**/data/NYSE-LOAR.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }))
  await page.goto('/#/stock/NYSE:LOAR/dcf')
  await expect(page.getByTestId('dcf-fair-value')).toBeVisible({ timeout: 30000 })
  const chart = page.getByTestId('earnings-cash')
  await expect(chart.getByRole('img')).toBeVisible({ timeout: 30000 })
  await expect(chart).not.toContainText('22620')
  await chart.locator('summary').click()
  const table = chart.getByTestId('earnings-cash-table')
  await expect(table).toContainText('2024')
  await expect(table).toContainText('2025')
  await expect(table).not.toContainText('2023')
})
