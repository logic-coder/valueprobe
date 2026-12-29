import { expect, test } from '@playwright/test'
import { mockApi, publishedEntry, publishedPolicyVersion } from './support/api-mock'
import { STOCK } from './support/pages/stock'

const ICBC = publishedEntry('SHSE:601398')
const ICBC_VALUE = ICBC.value.toFixed(2)
const JPM = publishedEntry('NYSE:JPM')
const FAIR = STOCK.fairValue
const openAdvanced = page => page.getByTestId('advanced-assumptions').locator('summary').click()

test.beforeEach(async ({ page }) => {
  await mockApi(page)
  await page.goto('/#/stock/SHSE:601398/dcf')
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE, { timeout: 20000 })
})

test('continuation stress uses published owner assumptions and the working quote', async ({ page }) => {
  const panel = page.getByTestId('continuation-stress')
  await expect(panel).toHaveCount(0) // ICBC uses residual income.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/stock/NASDAQ:AMZN/dcf')
  const values = panel.locator('.stress__figures > span')
  const margins = panel.locator('strong')
  await expect(values).toHaveCount(2)
  const initialValues = await values.allTextContents()
  const initialMargin = await margins.first().textContent()
  await page.getByRole('button', { name: /^参考报价/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('600')
  await page.keyboard.press('Enter')
  await expect(margins.first()).not.toHaveText(initialMargin)
  await expect(values).toHaveText(initialValues)
})

test('shows the published value by default and only edits this page', async ({ page }) => {
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
  await expect(page.getByTestId('value-context')).toContainText(publishedPolicyVersion)
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  const stress = page.getByTestId('margin-stress')
  await expect(stress.locator('.stress__headline-value')).toHaveText(await stress.locator('.stress__row .stress__value').last().innerText())
  const [resultBox, stressBox, formBox] = await Promise.all([
    page.getByTestId('dcf-result').boundingBox(),
    stress.boundingBox(),
    page.locator('.dcf__work').boundingBox(),
  ])
  expect(formBox.y).toBeGreaterThan(resultBox.y + resultBox.height - 2)
  expect(stressBox.y).toBeGreaterThan(formBox.y)
  expect(stressBox.y).toBeGreaterThan(resultBox.y + resultBox.height - 2)

  await page.locator('.input-section').first().fill('12')
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('dcf-trial-value')).toBeVisible()
  await expect(page.getByTestId('dcf-trial-value')).not.toContainText(ICBC_VALUE)
  const baseMargin = await page.getByTestId('dcf-margin-of-safety').innerText()
  await expect(page.getByTestId('dcf-trial-margin-of-safety')).toContainText('%')
  await expect(page.getByTestId('dcf-trial-margin-of-safety')).not.toHaveText(baseMargin)

  // Reset returns to the published inputs; the artifact itself is untouched.
  await page.locator('.q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item:has-text("恢复默认值")').click()
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('dcf-trial-margin-of-safety')).toHaveCount(0)
})

test('renders the calculator with the live defaults', async ({ page }) => {
  await expect(page.locator(FAIR)).toContainText(`¥ ${ICBC_VALUE}`)
  await expect(page.getByTestId('long-run-pe')).toHaveCount(0)
  await expect(page.locator('.input-section').first()).toHaveValue('10')
  await expect(page.locator('text=多数年份没有盈利')).toBeVisible()
  await expect(page.locator('.dcf__warn')).toBeVisible()
})

test('recalculates when the discount rate changes', async ({ page }) => {
  await page.locator('.input-section').first().fill('12')
  await page.waitForTimeout(400)
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('dcf-trial-value')).not.toContainText(ICBC_VALUE)
  await page.locator('.q-btn:has(i:has-text("add"))').first().click()
  await page.waitForTimeout(300)
  await expect(page.locator('.input-section').first()).toHaveValue('13')
})

test('drags assumption sliders and restores each default', async ({ page }) => {
  const discount = page.getByTestId('field-discount')
  const discountSlider = page.getByRole('slider', { name: '折现率' })
  const sliderBox = await discountSlider.boundingBox()
  await page.mouse.move(sliderBox.x + sliderBox.width / 2, sliderBox.y + sliderBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(sliderBox.x + sliderBox.width * 0.65, sliderBox.y + sliderBox.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(discount).not.toHaveValue('10')
  await page.getByTestId('track-discount').getByRole('button', { name: '恢复默认假设' }).click()
  await expect(discount).toHaveValue('10')
  await expect(page.getByTestId('assumption-state')).toHaveText('默认假设')

  const growth = page.getByTestId('field-growth')
  const defaultGrowth = await growth.inputValue()
  const growthSlider = page.getByRole('slider', { name: '增长率' })
  await growthSlider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(growth).not.toHaveValue(defaultGrowth)
  await page.getByTestId('track-growth').getByRole('button', { name: '恢复默认假设' }).click()
  await expect(growth).toHaveValue(defaultGrowth)

  await discount.fill('20')
  await discount.press('Tab')
  await expect(discountSlider).toHaveValue('20')
  await discountSlider.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(discount).toHaveValue('19.99')
  await page.getByTestId('track-discount').getByRole('button', { name: '恢复默认假设' }).click()

  await growth.fill('-5')
  await growth.press('Tab')
  await expect(growthSlider).toHaveValue('-5')
  await growthSlider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(growth).toHaveValue('-4.99')
  await page.getByTestId('track-growth').getByRole('button', { name: '恢复默认假设' }).click()
  await expect(growth).toHaveValue(defaultGrowth)
})

test('clamps trial rate controls at the shared boundaries', async ({ page }) => {
  const discount = page.getByTestId('field-discount')
  await discount.fill('0')
  await discount.press('Tab')
  await discount.locator('..').locator('.q-btn').first().click()
  await expect(discount).toHaveValue('0')

  await openAdvanced(page)
  const terminal = page.getByTestId('field-terminal-growth')
  await terminal.fill('-101')
  await terminal.press('Tab')
  await expect(terminal).toHaveValue('-100')
  await terminal.locator('..').locator('.q-btn').first().click()
  await expect(terminal).toHaveValue('-100')
})

test('marks a manual dial change as custom and always rebases presets', async ({ page }) => {
  const discount = page.getByTestId('field-discount')
  const preset = (name) => page.locator('.dcf__scenario-btns').getByRole('button', { name })
  await preset('更乐观').click()
  await expect(discount).toHaveValue('9')
  await expect(preset('更乐观')).toHaveClass(/is-active/)
  await discount.fill('20')
  await expect(discount).toHaveValue('20')
  await expect(preset('更乐观')).not.toHaveClass(/is-active/)
  await expect(page.locator('.dcf__scenario-custom')).toBeVisible()
  // The bear preset applies to the saved baseline (10), not the edited 20.
  await preset('更谨慎').click()
  await expect(discount).toHaveValue('11')
  await preset('更乐观').click()
  await preset('更谨慎').click()
  await expect(discount).toHaveValue('11')
  await preset('默认').click()
  await expect(discount).toHaveValue('10')
  await expect(page.locator('.dcf__scenario-custom')).toHaveCount(0)
})

test('keeps the trial active when only scenario dials return to default', async ({ page }) => {
  await page.getByRole('button', { name: /每股收益.*点击修改/ }).click()
  await page.getByRole('spinbutton', { name: /每股收益/ }).fill('0.8')
  await page.keyboard.press('Enter')
  await page.locator('.dcf__scenario-btns').getByRole('button', { name: '更乐观' }).click()
  await page.locator('.dcf__scenario-btns').getByRole('button', { name: '默认' }).click()
  await expect(page.getByTestId('dcf-trial-value')).toBeVisible()
  await expect(page.getByTestId('assumption-state')).toHaveText('自定义')
})

test('keeps the current preset when only the quote changes', async ({ page }) => {
  await page.locator('.dcf__scenario-btns').getByRole('button', { name: '更乐观' }).click()
  await page.getByRole('button', { name: /^参考报价/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('7')
  await page.keyboard.press('Enter')
  await expect(page.locator('.dcf__scenario-btns').getByRole('button', { name: '更乐观' })).toHaveClass(/is-active/)
})

test('switches between eps and free cash flow bases', async ({ page }) => {
  await openAdvanced(page)
  // ICBC is a bank: its operating cash flow is not shareholder cash, so the
  // free-cash-flow basis correctly has no value and says so.
  await page.locator('.q-radio').nth(1).click()
  await page.waitForTimeout(400)
  await expect(page.getByTestId('dcf-trial-value')).toContainText('n/a')
  await page.locator('.q-radio').nth(0).click()
  await page.waitForTimeout(400)
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
})

test('adds tangible book value to the fair value', async ({ page }) => {
  await openAdvanced(page)
  await page.getByRole('button', { name: '每股折现' }).click()
  await expect(page.getByTestId('long-run-pe')).toContainText((Number(ICBC.price) / ICBC.inputs.eps).toFixed(2))
  await expect(page.getByTestId('long-run-note')).toContainText('不是内在价值')
  await page.locator('.q-checkbox').click()
  await page.waitForTimeout(400)
  await expect(page.getByTestId('dcf-trial-value')).toContainText('25.82')
})

test('shows the reverse DCF expectation', async ({ page }) => {
  await openAdvanced(page)
  await page.getByRole('button', { name: '每股折现' }).click()
  await expect(page.locator(STOCK.result)).toContainText('价格隐含增速')
  await expect(page.getByTestId('reverse-growth')).toBeVisible()
  await page.locator(STOCK.result + ' .a-popover', { hasText: '价格隐含增速' }).dispatchEvent('pointerenter', { pointerType: 'mouse' })
  await expect(page.locator('.a-popover__card', { hasText: '不是用来计算内在价值的采用增速' })).toBeVisible()
})

test('reports a funding-constrained reverse DCF as unsolved instead of a growth rate', async ({ page }) => {
  await page.goto('/#/stock/HKSE:01113/dcf')
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
  await openAdvanced(page)
  await page.getByRole('button', { name: '每股折现' }).click()
  await page.getByRole('button', { name: /^参考报价/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('4.91')
  await page.keyboard.press('Enter')
  // HKSE:01113 is scenario, so a small explicit trial edit exposes the trial-only reverse metric.
  await page.getByTestId('field-discount').fill('10.99')
  await page.getByTestId('field-discount').press('Tab')
  // v4 caps the default terminal growth at the funding ROE (3.4529%). Raise the
  // explicit trial back to 4% to reproduce a funding-constrained trial case.
  await page.getByTestId('field-terminal-growth').fill('4')
  await page.getByTestId('field-terminal-growth').press('Tab')
  await expect(page.getByTestId('assumption-state')).toHaveText('自定义')
  const reverse = page.getByTestId('reverse-growth')
  await expect(reverse).toHaveAttribute('data-state', 'reverse_funding_required')
  await expect(reverse).toContainText('需要外部股权融资')
  await expect(reverse).not.toContainText('%')
})

test('reset restores the defaults from the menu', async ({ page }) => {
  await page.locator('.input-section').first().fill('13')
  await expect(page.locator('.input-section').first()).toHaveValue('13')
  await page.locator('.q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item:has-text("恢复默认值")').click()
  await expect(page.locator('.input-section').first()).not.toHaveValue('13')
})

test('mobile trials preserve the published stress comparison and let readers reach the controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const jump = page.getByRole('button', { name: '调整假设' })
  await expect(jump).toBeInViewport()
  await jump.click()
  await expect(page.getByRole('heading', { name: '调整假设' })).toBeFocused()
  await expect(page.getByRole('button', { name: /每股收益.*点击修改/ })).toBeInViewport()
  await expect(page.getByTestId('advanced-assumptions')).not.toHaveAttribute('open', '')
  const comparison = page.getByTestId('margin-stress')
  await expect(comparison).toBeVisible()
  const original = await comparison.locator('strong').allTextContents()
  await page.getByTestId('field-discount').fill('13')
  await page.getByTestId('field-discount').press('Tab')
  await expect(comparison).toContainText('按公开估值假设测算')
  expect(await comparison.locator('strong').allTextContents()).toEqual(original)
  await expect(page.locator('.dcf__band-col')).toHaveCSS('position', 'static')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  expect(await page.evaluate(() => window.visualViewport.width)).toBe(390)
})

test('discount help follows the v4 policy for the real JPM record', async ({ page }) => {
  await page.goto('/#/stock/NYSE:JPM/dcf')
  await expect(page.getByTestId('dcf-fair-value')).toContainText('$', { timeout: 30000 })
  await openAdvanced(page)
  await expect(page.getByTestId('field-discount')).toHaveValue(String(JPM.inputs.discountRate))
  const help = page.locator('.dcf__field-label .a-popover', { hasText: '要求回报率' }).first()
  await help.dispatchEvent('pointerenter', { pointerType: 'mouse' })
  const card = page.locator('.a-popover__card').first()
  await expect(card).toContainText('直接加 6 个百分点，不向上取整')
  await expect(card).toContainText('不低于 10%，不高于 30%')
  await expect(card).not.toContainText('向上取整后再加 6')
})

test('shows field help in a popover', async ({ page }) => {
  await openAdvanced(page)
  // dispatch rather than hover: the popover opens on mouseenter, and a real
  // pointer move races the layout under parallel workers.
  const growthHelp = page.locator('.dcf .a-popover', { hasText: '快速成长阶段' }).first()
  await growthHelp.dispatchEvent('pointerenter', { pointerType: 'mouse' })
  await expect(page.locator('.a-popover__card').first()).toBeVisible()
  await expect(page.locator('.a-popover__card').first()).toContainText('快速成长阶段')
})

test('the result labels open their help', async ({ page }) => {
  for (const [label, text] of [['默认价', '不是目标价'], ['安全边际', '负值表示']]) {
    await page.locator(STOCK.result + ' .a-popover', { hasText: label }).dispatchEvent('pointerenter', { pointerType: 'mouse' })
    await expect(page.locator('.a-popover__card', { hasText: text })).toBeVisible()
    await page.keyboard.press('Escape')
  }
})

test('help buttons open from the keyboard and close on Escape or focus loss', async ({ page }) => {
  const help = page.locator('.dcf__field-label .a-popover').first()
  await help.focus()
  await expect(help).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Enter')
  await expect(help).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.a-popover__card').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(help).toHaveAttribute('aria-expanded', 'false')
  await expect(help).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(help).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Tab')
  await expect(help).toHaveAttribute('aria-expanded', 'false')
  await expect(help).not.toBeFocused()
})

test('shows a primary reset beside edited assumptions and preserves focus after reset', async ({ page }) => {
  const reset = page.locator('.dcf__restore--head')
  const heading = page.locator('#dcf-assumptions h2')
  await expect(reset).toHaveCount(0)
  await page.getByTestId('field-discount').fill('13')
  await expect(reset).toBeVisible()
  await reset.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('field-discount')).toHaveValue('10')
  await expect(reset).toHaveCount(0)
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport()

  await page.getByTestId('field-discount').fill('13')
  await page.getByTestId('restore-default-assumptions').click()
  await expect(page.getByTestId('restore-default-assumptions')).toHaveCount(0)
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport()
})

test('wide screens place diagnostics side by side and section links move focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const stress = page.getByTestId('margin-stress')
  const sensitivity = page.locator('#dcf-sensitivity')
  await stress.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)))
  const [stressBox, sensitivityBox] = await Promise.all([stress.boundingBox(), sensitivity.boundingBox()])
  expect(sensitivityBox.x).toBeGreaterThan(stressBox.x + stressBox.width)
  expect(Math.abs(sensitivityBox.y - stressBox.y)).toBeLessThan(2)
  await page.getByRole('navigation', { name: '估值页章节' }).getByRole('button', { name: '敏感性' }).click()
  await expect(sensitivity).toBeFocused()
  await expect(sensitivity).toBeInViewport()
  await expect(page).toHaveURL(/#\/stock\/SHSE:601398\/dcf$/)
})

test('wide manual mode gives sensitivity the full diagnostics width', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fv-source-state', JSON.stringify({
      'SHSE:601398': { state: 'manual', source: 'manual', dataAt: Date.now() },
    }))
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.reload()
  await expect(page.locator('.data-banner--manual')).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: /每股收益.*点击修改/ }).click()
  await page.getByRole('spinbutton', { name: /每股收益/ }).fill('0.98')
  await page.keyboard.press('Enter')
  await page.getByTestId('field-growth').fill('3')
  await page.getByTestId('field-growth').press('Tab')
  await expect(page.getByTestId('margin-stress')).toHaveCount(0)
  await expect(page.locator('.dcf__provenance')).toHaveCount(0)
  const diagnostics = page.locator('.dcf__diagnostics')
  const sensitivity = page.locator('#dcf-sensitivity')
  await expect(diagnostics).toHaveClass(/dcf__diagnostics--single/)
  await expect(sensitivity).toBeVisible()
  const [diagnosticsBox, sensitivityBox] = await Promise.all([diagnostics.boundingBox(), sensitivity.boundingBox()])
  expect(Math.abs(diagnosticsBox.x - sensitivityBox.x)).toBeLessThan(1)
  expect(Math.abs(diagnosticsBox.width - sensitivityBox.width)).toBeLessThan(1)
})

test('wide comparison refusals keep provenance beside sensitivity without an empty stress cell', async ({ page }) => {
  await page.route('**/data/valuation/**/SHSE-601398.json', async (route) => {
    const release = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-2))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ release, entry: { ...ICBC, comparisonStatus: 'unit_unverified' } }),
    })
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.reload()
  await expect(page.getByTestId('comparison-note')).toBeVisible({ timeout: 20000 })
  await expect(page.getByTestId('margin-stress')).toHaveCount(0)
  const diagnostics = page.locator('.dcf__diagnostics')
  const provenance = page.getByTestId('valuation-provenance')
  const sensitivity = page.locator('#dcf-sensitivity')
  await expect(diagnostics).not.toHaveClass(/dcf__diagnostics--single/)
  await expect(provenance).toBeVisible()
  await expect(sensitivity).toBeVisible()
  await Promise.all([provenance, sensitivity].map((locator) => locator.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)))))
  const [provenanceBox, sensitivityBox] = await Promise.all([provenance.boundingBox(), sensitivity.boundingBox()])
  expect(sensitivityBox.x).toBeGreaterThan(provenanceBox.x + provenanceBox.width)
  expect(Math.abs(sensitivityBox.y - provenanceBox.y)).toBeLessThan(2)
})

test('wide layouts use the full diagnostics width when sensitivity is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.getByTestId('field-growth').fill('')
  await expect(page.locator('#dcf-sensitivity')).toHaveCount(0)
  const diagnostics = page.locator('.dcf__diagnostics')
  const stress = page.getByTestId('margin-stress')
  await expect(diagnostics).toHaveClass(/dcf__diagnostics--single/)
  await expect(stress).toBeVisible()
  const [diagnosticsBox, stressBox] = await Promise.all([diagnostics.boundingBox(), stress.boundingBox()])
  expect(Math.abs(diagnosticsBox.x - stressBox.x)).toBeLessThan(1)
  expect(Math.abs(diagnosticsBox.width - stressBox.width)).toBeLessThan(1)
})

test('the header price is the working price', async ({ page }) => {
  const stress = page.getByTestId('margin-stress')
  const stressBefore = await stress.locator('strong').allTextContents()
  expect(stressBefore).toHaveLength(2)
  const header = page.getByRole('button', { name: /^参考报价/ })
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
  const marginBefore = await page.locator(STOCK.margin).innerText()
  await header.click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('7')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /^参考报价 ¥ ?7\.00/ })).toBeVisible()
  await expect(page.getByTestId('price-echo')).toContainText('¥ 7.00')
  await expect(stress.locator('strong').first()).not.toHaveText(stressBefore[0])
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
  await expect(page.getByText('查看估值依据')).toBeVisible()
  await expect(page.getByTestId('valuation-provenance')).toContainText('参考报价由你输入')
  await expect(page.locator('.dcf__label-text', { hasText: '按自填报价的安全边际' })).toBeVisible()
  await expect(page.locator(STOCK.margin)).not.toHaveText(marginBefore)
  await page.getByRole('button', { name: /^参考报价 ¥ ?7\.00/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('')
  await page.keyboard.press('Enter')
  await expect(page.locator(STOCK.margin)).toContainText('n/a')
  await expect(stress).toHaveCount(0)
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
})

test('uses a shared pressure axis for margins below minus 100 percent', async ({ page }) => {
  await page.getByRole('button', { name: /^参考报价/ }).click()
  await page.getByRole('spinbutton', { name: /参考报价/ }).fill('50')
  await page.keyboard.press('Enter')
  const stress = page.getByTestId('margin-stress')
  await expect(stress.locator('.stress__axis')).not.toContainText('−100%')
  // The published default is already the headline card; only the two stricter rows remain.
  await expect(stress.locator('.stress__row')).toHaveCount(2)
  const widths = await stress.locator('.stress__track i').evaluateAll(bars => bars.map(bar => bar.getBoundingClientRect().width))
  expect(widths).toHaveLength(2)
  expect(widths[1]).toBeGreaterThan(widths[0])
})

test('says when the published value has no cash cross-check', async ({ page }) => {
  const symbol = 'HKSE:00066'
  await page.goto('/#/stock/' + symbol + '/dcf')
  await expect(page.locator(FAIR)).toContainText(publishedEntry(symbol).value.toFixed(2), { timeout: 20000 })
  await expect(page.getByTestId('dcf-cash-check')).toHaveCount(0)
  await expect(page.getByTestId('dcf-cash-missing')).toContainText('未做现金口径核对')
})

test('editing earnings starts a trial and restores the original value on reset', async ({ page }) => {
  await page.getByRole('button', { name: /每股收益.*点击修改/ }).click()
  await page.getByRole('spinbutton', { name: /每股收益/ }).fill('0.8')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('value-title')).toContainText('ValueProbe 公允价')
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('dcf-trial-value')).not.toContainText(ICBC_VALUE)
  await page.locator('.q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item:has-text("恢复默认值")').click()
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
})

test('switches the interface language', async ({ page }) => {
  await page.locator('.header-actions a', { hasText: 'EN' }).click()
  await page.waitForTimeout(500)
  await expect(page.locator('.dcf__label-text', { hasText: 'Default price' })).toBeVisible()
  // Banner copy, panel titles and the About page are translated too.
  await expect(page.locator('.dcf__head-hint')).toHaveText('Results update as inputs change')
  await expect(page.locator('.dcf__form')).toContainText('Edit the reference price beside the company name')
  await page.goto('/#/about')
  await expect(page.locator('.about__title')).toHaveText('About ValueProbe')
  await expect(page.locator('.about')).not.toContainText(/CORS|User-Agent|\.env/)
  await expect(page.locator('.about')).toContainText('The margin of safety uses the displayed quote.')
  await page.goto('/#/method')
  const method = page.getByTestId('method')
  await expect(method.locator('[data-release-claim]')).toHaveAttribute('data-release-claim', 'research-preview')
  await expect(method).toContainText('research preview')
  await expect(method).toContainText('Default assumptions')
  await expect(method).toContainText(publishedPolicyVersion === 'v4' ? 'Cash is a cross-check only' : 'the model uses their midpoint')
  await expect(method.getByRole('link', { name: 'Download current valuation data (JSON)' })).toBeVisible()
  await expect(method).not.toContainText(/npm run|public\/data|RATE_FALLBACK|STALE_PRICE|usd_proxy/)
  await page.goto('/#/stock/BAD')
  await expect(page.locator('.notfound__title')).toHaveText('No such symbol')
  await page.goto('/#/stock/SHSE:601398/dcf')
  await page.locator('.header-actions a', { hasText: '中文' }).click()
  await page.waitForTimeout(500)
  await expect(page.locator('.dcf__label-text', { hasText: '默认价' })).toBeVisible()
})

test('keeps the card rows in a fixed order', async ({ page }) => {
  const order = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.dcf__field-label, .dcf__scenario-label, [data-testid="dcf-result"] .dcf__label-text')]
    return labels.map((row) => row.innerText.replace(/\s+/g, ' ').trim())
  })
  const expected = ['默认价', '安全边际', '正常化每股盈利', '要求回报率', '起始增速', '情景']
  const indexes = expected.map((label) => order.findIndex((row) => row.includes(label)))
  expect(indexes.every((index) => index >= 0)).toBe(true)
  expect([...indexes].sort((a, b) => a - b)).toEqual(indexes)
  await expect(page.getByTestId('field-growth-years')).toBeHidden()
  await openAdvanced(page)
  await expect(page.getByTestId('field-growth-years')).toBeVisible()
})


test('keeps the console clean', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.reload()
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE, { timeout: 20000 })
  await page.waitForTimeout(1200)
  expect(errors).toEqual([])
})

test('shows a sensitivity matrix around the current assumptions', async ({ page }) => {
  await expect(page.locator('.sens__grid')).toBeVisible()
  await expect(page.locator('.sens__grid tbody td')).toHaveCount(25)
  const center = page.locator('.sens__grid td.is-center')
  await expect(center).toHaveCount(1)
  await expect(center).toHaveText(await page.locator(FAIR).innerText())
  // A bank's return fades to the discount rate, so this window stays in one band.
  // Owner earnings still spreads far enough to tint a cell.
  await openAdvanced(page)
  await page.getByRole('button', { name: '每股折现' }).click()
  await expect(page.locator('.sens__grid td.cell--good, .sens__grid td.cell--bad').first()).toBeVisible()
})


test('owner and cash-proxy sensitivity centres match the published headline after context unification', async ({ page }) => {
  for (const symbol of ['NASDAQ:QCOM', 'NASDAQ:AVGO']) {
    const entry = publishedEntry(symbol)
    await page.goto('/#/stock/' + symbol + '/dcf')
    await expect(page.locator(FAIR)).toContainText(entry.value.toFixed(2), { timeout: 20000 })
    const center = page.locator('.sens__grid td.is-center')
    await expect(center).toHaveCount(1)
    await expect(center).toHaveText(await page.locator(FAIR).innerText())
  }
})

test('the owner sensitivity centre moves with the trial and returns to the published value on reset', async ({ page }) => {
  const entry = publishedEntry('NASDAQ:QCOM')
  const value = page.locator(FAIR)
  const center = page.locator('.sens__grid td.is-center')
  await page.goto('/#/stock/NASDAQ:QCOM/dcf')
  await expect(value).toContainText(entry.value.toFixed(2), { timeout: 20000 })
  const published = await value.innerText()
  await expect(center).toHaveText(published)
  await page.getByTestId('field-discount').fill('12')
  await page.getByTestId('field-discount').press('Tab')
  const trialValue = page.getByTestId('dcf-trial-value')
  await expect(trialValue).toBeVisible()
  await expect(trialValue).not.toContainText(entry.value.toFixed(2))
  await expect(center).toHaveText(await trialValue.innerText())
  await page.getByTestId('field-discount').fill(String(entry.inputs.discountRate))
  await page.getByTestId('field-discount').press('Tab')
  await expect(trialValue).toHaveCount(0)
  await expect(value).toContainText(entry.value.toFixed(2))
  await expect(center).toHaveText(published)
})

test('the matrix follows a changed discount rate', async ({ page }) => {
  await page.locator('.input-section').first().fill('20')
  await page.locator('.input-section').first().blur()
  await page.waitForTimeout(500)
  await expect(page.locator('.sens__grid tbody th').first()).toHaveText('18%')
  await expect(page.locator('.sens__grid tbody th').last()).toHaveText('22%')
})

test('builds the discount rate from its parts', async ({ page }) => {
  await openAdvanced(page)
  await page.locator('.dcf__wacc-btn').click()
  const dialog = page.locator('.q-dialog')
  await expect(dialog).toBeVisible()
  const inputs = dialog.locator('input')
  await inputs.nth(0).fill('5')
  await inputs.nth(1).fill('6')
  await inputs.nth(2).fill('1.2')
  await expect(dialog).toContainText('12%')
  await dialog.locator('button', { hasText: '应用' }).click()
  await expect(page.locator('.input-section').first()).toHaveValue('12')
})

test('scenario presets move the assumptions and restore the base', async ({ page }) => {
  await page.locator('.dcf__scenario-btns button', { hasText: '更乐观' }).click()
  await page.waitForTimeout(400)
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('dcf-trial-value')).not.toContainText(ICBC_VALUE)
  await page.locator('.dcf__scenario-btns button', { hasText: '默认' }).click()
  await page.waitForTimeout(400)
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.getByTestId('dcf-trial-value')).toHaveCount(0)
  await expect(page.getByTestId('assumption-state')).toHaveText('默认假设')
  await expect(page.locator('.input-section').first()).toHaveValue('10')
})

test('pins a source for the symbol and releases it again', async ({ page }) => {
  await page.locator('.dcf .q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item', { hasText: '季度快照' }).click()
  const banner = page.locator('.data-banner')
  await expect(banner).toBeVisible({ timeout: 20000 })
  await expect(banner).toContainText('季度快照', { timeout: 20000 })
  await page.locator('.dcf .q-btn:has-text("more_vert")').first().click()
  await page.locator('.q-menu .q-item', { hasText: '自动选择' }).click()
  await expect(page.locator('.data-banner--published')).toContainText('季度快照', { timeout: 20000 })
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
})

test('cross-checks the price against peer multiples', async ({ page }) => {
  const table = page.locator('.mcheck__table')
  await expect(table).toBeVisible()
  await expect(table.locator('tbody tr')).toHaveCount(3)
  const pe = table.locator('tbody tr').first()
  await expect(pe.locator('td').nth(0)).toContainText('×')
  const before = await pe.locator('td').nth(2).innerText()
  await pe.locator('input').fill('20')
  await page.waitForTimeout(400)
  await expect(pe.locator('td').nth(2)).not.toHaveText(before)
  await expect(pe.locator('td').nth(3)).toContainText('%')
})

test('has no share surface and ignores valuation query parameters', async ({ page }) => {
  // Share links were removed with the share/print surfaces (DEVIATIONS D37), so
  // old query strings no longer seed the form; the page opens on its own defaults.
  await page.goto('/#/stock/SHSE:601398/dcf?r=15&g=7&tbv1=1')
  await expect(page.locator('.input-section').first()).toHaveValue('10', { timeout: 20000 })
  await expect(page.locator(FAIR)).toContainText(ICBC_VALUE)
  await expect(page.locator('.dcf__share-btn')).toHaveCount(0)
})

test('does not ask a quote host for peers that have no local file', async ({ page }) => {
  const hits = []
  page.on('request', (request) => {
    if (/\/em\/|push2\.eastmoney/.test(request.url())) hits.push(request.url())
  })
  await page.locator(STOCK.peers).scrollIntoViewIfNeeded()
  await expect(page.locator('.peers__empty')).toContainText('暂无同行参考报价', { timeout: 20000 })
  expect(hits).toHaveLength(0)
})
