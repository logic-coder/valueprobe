import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { publishedRow } from '../../src/lib/watchlistView'

const v4 = JSON.parse(readFileSync('public/data/intrinsic/v4.json', 'utf8'))
const entries = Object.values(v4.entries)
const translate = (key) => key

describe('research-preview stock state consistency across list views', () => {
  it('shows a visible no-published-value label for refused entries and hides the value/margin consistently', () => {
    const refused = entries.filter((entry) => entry.status !== 'ok')
    expect(refused.length).toBeGreaterThan(0)
    for (const entry of refused) {
      const row = publishedRow({ name: entry.name, currency: '$' }, entry, translate)
      expect(row.fairValue, entry.symbol).toBeNull()
      expect(row.mos, entry.symbol).toBeNull()
      expect(row.comparisonLabel, entry.symbol).toBe('policy_refused_title')
      expect(row.comparisonEligible, entry.symbol).toBe(false)
    }
  })

  it('keeps scenario / non-point-estimable values visible, with a state label and no margin', () => {
    const scenarioOrNonComparable = entries.filter((entry) => entry.status === 'ok' && ['scenario', 'non-comparable'].includes(entry.inputs?.comparability) && !entry.comparisonStatus)
    expect(scenarioOrNonComparable.length).toBeGreaterThan(0)
    for (const entry of scenarioOrNonComparable) {
      const row = publishedRow({ name: entry.name, currency: '$' }, entry, translate)
      expect(row.fairValue, entry.symbol).toBe(entry.value)
      expect(row.mos, entry.symbol).toBeNull()
      expect(row.comparisonLabel, entry.symbol).toBe('comparability_' + entry.inputs.comparability.replace('-', '_'))
      expect(row.comparisonEligible, entry.symbol).toBe(false)
    }
  })

  it('uses the specific comparison-status label for cash-flow, historical and unverified-unit states', () => {
    const withStatus = entries.filter((entry) => entry.status === 'ok' && entry.comparisonStatus)
    expect(withStatus.length).toBeGreaterThan(0)
    for (const entry of withStatus) {
      const row = publishedRow({ name: entry.name, currency: '$' }, entry, translate)
      expect(row.fairValue, entry.symbol).toBe(entry.value)
      expect(row.mos, entry.symbol).toBeNull()
      expect(row.comparisonLabel, entry.symbol).toBe('comparison_short_' + entry.comparisonStatus)
      expect(row.comparisonEligible, entry.symbol).toBe(false)
    }
  })

  it('never shows a margin in a list unless the published row is comparison-eligible', () => {
    for (const entry of entries) {
      const row = publishedRow({ name: entry.name, currency: '$' }, entry, translate)
      if (row.mos !== null) {
        expect(row.comparisonEligible, entry.symbol).toBe(true)
        expect(row.comparisonLabel, entry.symbol).toBe('')
      }
    }
  })
})

describe('preview list and stock explanatory copy', () => {
  it('explains why a displayed value may have no margin on both list pages and the stock detail', () => {
    const watchlist = readFileSync('src/pages/WatchlistPage.vue', 'utf8')
    const compare = readFileSync('src/pages/ComparePage.vue', 'utf8')
    const zh = JSON.parse(readFileSync('src/i18n/zh-Hans.json', 'utf8'))
    const en = JSON.parse(readFileSync('src/i18n/en-US.json', 'utf8'))
    expect(watchlist).toContain("t('list_margin_note')")
    expect(compare).toContain("t('list_margin_note')")
    expect(zh.list_margin_note).toContain('安全边际')
    expect(zh.list_margin_note).toContain('只有')
    expect(zh.list_margin_note).toContain('历史估值')
    expect(zh.list_margin_note).toContain('股份单位待确认')
    expect(zh.comparability_desc).toContain('安全边际')
    expect(en.list_margin_note).toContain('margin of safety')
    expect(en.list_margin_note).toContain('historical or share-basis-unverified')
    expect(en.comparability_desc).toContain('margin of safety')
  })
})
