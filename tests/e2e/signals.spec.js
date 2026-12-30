import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mockApi } from './support/api-mock'
import { pauseSignalPolicy } from '../../scripts/signal-policy.mjs'

const liveSignals = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/signals.json'), 'utf8'))
const activeSignals = structuredClone(liveSignals.state === 'paused' ? liveSignals.lastQualified : liveSignals)
if (liveSignals.state === 'paused') delete activeSignals.sha256
const signalCount = activeSignals.rows.length
const firstPriceDate = activeSignals.rows[0].priceDate
const topMargin = activeSignals.rows.reduce((best, row) => row.v4Margin > best.v4Margin ? row : best)
const topAnchor = activeSignals.rows.reduce((best, row) => row.anchoredMargin > best.anchoredMargin ? row : best)
const lowestAnchor = activeSignals.rows.reduce((best, row) => row.anchoredMargin < best.anchoredMargin ? row : best)
const committedPaused = liveSignals.state === 'paused'

test('signals page renders the committed V4.4 signal state from the production artifact', async ({ page }) => {
  await mockApi(page)
  await page.goto('/#/signals')
  await expect(page.locator('.signals__table tbody tr')).toHaveCount(signalCount)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v4 可比点估计' })).toHaveCount(signalCount)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v3 回退' })).toHaveCount(0)
  await expect(page.locator('.signals__table tbody tr').first()).toContainText(firstPriceDate)
  await expect(page.locator('.signals__table tbody tr').first().locator('a')).toHaveAttribute('href', /#\/stock\/[A-Z]+:[A-Z0-9.^-]+\/dcf/)
  await expect(page.locator('.signals__links a').first()).toHaveAttribute('href', /\/data\/valuation\/[a-f0-9]{20}\/signals\.json$/)
  if (committedPaused) {
    await expect(page.getByRole('heading', { name: '筛选已暂停', exact: true })).toBeVisible()
    await expect(page.locator('.signals__paused')).toContainText('当前筛选为 0 条')
    await expect(page.locator('.signals__summary')).toContainText('当前筛选 0 条')
    await expect(page.locator('.signals__summary')).toContainText('按当前批次重算的 V4.4 参考 ' + signalCount + ' 条')
    await expect(page.locator('.signals__lead')).toContainText(activeSignals.generatedAt)
    await expect(page.locator('.signals__reference-note')).toContainText(activeSignals.generatedAt)
    await expect(page.locator('.signals__note', { hasText: '按当前批次重算的参考条目' })).toContainText('下方 ' + signalCount + ' 条')
    await expect(page).toHaveTitle(/筛选已暂停 · valueprobe/)
    await expect(page.locator('.signals__links a').first()).toHaveAttribute('download', 'signals-paused.json')
    await expect(page.locator('.signals__links a').first()).toHaveText('下载暂停状态 JSON')
  } else {
    await expect(page.getByRole('heading', { name: /V4\.4 可比双边际 10% 信号/ })).toBeVisible()
    await expect(page.locator('.signals__summary')).toContainText(String(signalCount))
    await expect(page.locator('.signals__summary')).toContainText('旧候选移除 ' + activeSignals.legacyAccounting.removed.length + ' 条')
    await expect(page).toHaveTitle(/V4\.4 可比双边际 10% 信号 · valueprobe/)
  }
})

test('paused signal artifact shows an empty current screen and previous V4.4 rows only as reference', async ({ page }) => {
  await mockApi(page)
  const paused = pauseSignalPolicy(activeSignals, '2026-12-20T00:00:00.000Z')
  const pausedRelease = 'b'.repeat(20)
  await page.route('**/data/valuation/meta.json', async (route) => {
    const response = await route.fetch()
    const meta = await response.json()
    await route.fulfill({ response, json: { ...meta, release: pausedRelease, signals: { ...meta.signals, state: 'paused' } } })
  })
  await page.route('**/data/valuation/' + pausedRelease + '/signals.json', (route) => route.fulfill({ json: paused }))
  await page.goto('/#/signals')
  await expect(page.getByRole('heading', { name: '筛选已暂停', exact: true })).toBeVisible()
  await expect(page.locator('.signals__paused')).toContainText('当前筛选为 0 条')
  await expect(page.locator('.signals__summary')).toContainText('当前筛选 0 条')
  await expect(page.locator('.signals__summary')).toContainText('按当前批次重算的 V4.4 参考 ' + signalCount + ' 条')
  await expect(page.locator('.signals__note', { hasText: '按当前批次重算的参考条目' })).toContainText('下方 ' + signalCount + ' 条')
  await expect(page.locator('.signals__reference-note')).toContainText('不是当前筛选结果')
  await expect(page.locator('.signals__table tbody tr')).toHaveCount(signalCount)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v4 可比点估计' })).toHaveCount(signalCount)
  await expect(page.locator('.signals__table tbody tr', { hasText: 'v3 回退' })).toHaveCount(0)
  await expect(page.locator('.signals__table tbody tr').first()).toContainText(firstPriceDate)
  await expect(page).toHaveTitle(/筛选已暂停 · valueprobe/)
  const download = page.locator('.signals__links a').first()
  await expect(download).toHaveAttribute('href', new RegExp('/data/valuation/' + pausedRelease + '/signals\\.json$'))
  await expect(download).toHaveAttribute('download', 'signals-paused.json')
  await expect(download).toHaveText('下载暂停状态 JSON')
  const downloaded = await page.evaluate(async () => (await fetch(document.querySelector('.signals__links a').href)).json())
  expect(downloaded.state).toBe('paused')
  expect(downloaded.summary.signals).toBe(0)
  expect(downloaded.lastQualified.rows).toHaveLength(signalCount)
  await page.unroute('**/data/valuation/meta.json')
  await page.unroute('**/data/valuation/' + pausedRelease + '/signals.json')
  await page.reload()
  await expect(page.locator('.signals__table tbody tr')).toHaveCount(signalCount)
  if (committedPaused) {
    await expect(page.getByRole('heading', { name: '筛选已暂停', exact: true })).toBeVisible()
    await expect(page).toHaveTitle(/筛选已暂停 · valueprobe/)
  } else {
    await expect(page.getByRole('heading', { name: /V4\.4 可比双边际 10% 信号/ })).toBeVisible()
    await expect(page).toHaveTitle(/V4\.4 可比双边际 10% 信号 · valueprobe/)
  }
})

test('desktop signal headers sort by each column and toggle direction', async ({ page }) => {
  await mockApi(page)
  await page.goto('/#/signals')
  const rows = page.locator('.signals__table tbody tr')
  await expect(rows).toHaveCount(signalCount, { timeout: 20000 })
  await expect(page.locator('.signals__table thead th[aria-sort]')).toHaveCount(0)
  const headers = page.locator('.signals__table thead th')
  const buttons = page.locator('.signals__sort')
  const margins = async (column) => (await page.locator('.signals__table tbody tr').evaluateAll((rows, n) => rows.map((row) => {
    const cell = row.children[n - 1]
    return (cell.querySelector('.signals__margin') || cell).textContent
  }), column)).map((text) => Number(text.replace(/[^0-9.-]/g, '')))
  for (const [index, column, label] of [[4, 5, 'v4 评估值 / 安全边际'], [3, 4, 'v3 价值 / 安全边际（交叉检查）'], [2, 3, '股价']]) {
    await buttons.filter({ hasText: label }).click()
    await expect(headers.nth(index)).toHaveAttribute('aria-sort', 'descending')
    const descending = await margins(column)
    expect(descending).toHaveLength(signalCount)
    expect(descending).toEqual([...descending].sort((a, b) => b - a))
    await buttons.filter({ hasText: label }).click()
    await expect(headers.nth(index)).toHaveAttribute('aria-sort', 'ascending')
    const ascending = await margins(column)
    expect(ascending).toEqual([...ascending].sort((a, b) => a - b))
  }
  await buttons.filter({ hasText: 'v4 评估值 / 安全边际' }).click()
  await expect(rows.first()).toContainText(topMargin.name)
  await expect(page.locator('.signals__table thead th[aria-sort]')).toHaveCount(1)
  await buttons.filter({ hasText: '公司' }).click()
  await expect(headers.nth(0)).toHaveAttribute('aria-sort', 'ascending')
  await buttons.filter({ hasText: '公司' }).click()
  await expect(headers.nth(0)).toHaveAttribute('aria-sort', 'descending')
  await buttons.filter({ hasText: '报价日 / 原币' }).click()
  await expect(headers.nth(1)).toHaveAttribute('aria-sort', 'ascending')
  await expect(headers.nth(0)).not.toHaveAttribute('aria-sort')
})

test('mobile signal cards expose the same sorting as the desktop table', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page)
  await page.goto('/#/signals')
  const cards = page.locator('.signals__card')
  await expect(cards).toHaveCount(signalCount, { timeout: 20000 })
  await expect(page.locator('.signals__scroll')).toBeHidden()
  const sort = page.getByTestId('signals-mobile-sort')
  await expect(sort).toBeVisible()
  const select = sort.getByRole('combobox', { name: '排序' })
  await select.selectOption('anchor')
  await expect(cards.first()).toContainText(topAnchor.name)
  await sort.getByRole('button', { name: '切换排序方向' }).click()
  await expect(cards.first()).toContainText(lowestAnchor.name)
  await expect(select).toHaveValue('anchor')
})
