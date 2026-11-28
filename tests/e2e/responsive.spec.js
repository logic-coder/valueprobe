import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockApi } from './support/api-mock'

const assertNoRootOverflow = async (page, width) => {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    visualWidth: window.visualViewport.width,
  }))
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth)
  expect(Math.round(metrics.visualWidth)).toBe(width)
}

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test.beforeEach(async ({ page }) => {
    await mockApi(page)
    await page.addInitScript(() => window.localStorage.setItem('fv-watchlist', JSON.stringify(['SHSE:601398', 'NASDAQ:AAPL'])))
  })

  for (const width of [320, 390]) {
    test(`keeps lists and the calculator inside a ${width}px layout viewport`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })

      await page.goto('/#/watchlist')
      await expect(page.locator('.wl__table tbody tr')).toHaveCount(2, { timeout: 20000 })
      await expect(page.getByRole('heading', { level: 1, name: '自选股' })).toBeVisible()
      await assertNoRootOverflow(page, width)
      await expect(page.locator('.wl__table tbody')).toHaveCSS('display', 'grid')
      await expect(page.locator('.wl__table')).toHaveCSS('min-width', '0px')
      const removeBox = await page.locator('.wl__remove').first().boundingBox()
      expect(removeBox.width).toBeGreaterThanOrEqual(44)
      expect(removeBox.height).toBeGreaterThanOrEqual(44)

      await page.goto('/#/compare?s=SHSE:601398,NASDAQ:AAPL')
      await expect(page.locator('.cmp__table tbody tr')).toHaveCount(2, { timeout: 20000 })
      await expect(page.getByRole('heading', { level: 1, name: '并排比较' })).toBeVisible()
      await assertNoRootOverflow(page, width)
      await expect(page.locator('.cmp__table tbody')).toHaveCSS('display', 'grid')
      await expect(page.locator('.cmp__table')).toHaveCSS('min-width', '0px')
      const compareRemoveBox = await page.locator('.cmp__table .wl__remove').first().boundingBox()
      expect(compareRemoveBox.width).toBeGreaterThanOrEqual(44)
      expect(compareRemoveBox.height).toBeGreaterThanOrEqual(44)

      await page.goto('/#/stock/SHSE:601398/dcf')
      await expect(page.getByTestId('dcf-fair-value')).toContainText('10.68', { timeout: 20000 })
      await assertNoRootOverflow(page, width)
      const slider = page.getByRole('slider', { name: '折现率' })
      await slider.scrollIntoViewIfNeeded()
      const sliderBox = await slider.boundingBox()
      expect(sliderBox.height).toBeGreaterThanOrEqual(44)
      await page.touchscreen.tap(sliderBox.x + sliderBox.width * 0.7, sliderBox.y + sliderBox.height / 2)
      await expect(slider).not.toHaveValue('10')
      await expect(page.locator('.dcf__restore--head')).toBeVisible()
      await page.locator('.dcf__restore--head').click()
      await expect(slider).toHaveValue('10')

      const navigation = page.getByRole('navigation', { name: '估值页章节' })
      for (const [label, id] of [['假设', 'dcf-assumptions'], ['压力测试', 'dcf-stress'], ['敏感性', 'dcf-sensitivity'], ['交叉验证', 'dcf-checks']]) {
        await navigation.getByRole('button', { name: label }).click()
        const target = page.locator('#' + id)
        await expect(target).toBeFocused()
        const [targetBox, headerBox] = await Promise.all([target.boundingBox(), page.locator('.site-header').boundingBox()])
        expect(targetBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height)
      }

      if (width === 320) {
        const header = await page.locator('.site-header').boundingBox()
        expect(header.height).toBeLessThanOrEqual(120)
        await expect(page.locator('.brand__name')).toBeHidden()
        const gutter = await page.locator('.page-width-1440').first().evaluate((element) => parseFloat(getComputedStyle(element).paddingLeft))
        expect(gutter).toBe(12)
      }
    })
  }

  test('mobile comparison cards keep an accessible table structure', async ({ page }) => {
    await page.goto('/#/compare?s=SHSE:601398,NASDAQ:AAPL')
    await expect(page.locator('.cmp__table tbody tr')).toHaveCount(2, { timeout: 20000 })
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    const bad = result.violations.filter((item) => ['serious', 'critical'].includes(item.impact))
    expect(bad.map((item) => item.id + ' ' + (item.nodes[0]?.target || []).join(' '))).toEqual([])
  })
})
