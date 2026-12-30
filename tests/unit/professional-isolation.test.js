import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { KNOWN_FACT_ISSUES, KNOWN_FACT_ISSUE_SYMBOLS } from '../../src/config/knownFactIssues.js'
import {
  maskWithheldChart, maskWithheldFinancials, maskWithheldStock,
  withholdPublishedEntry, withholdPublishedValue,
} from '../../src/lib/publicationWithholdings.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { publishedValue } from '../../src/lib/policy.js'
import { buildPublishedContext } from '../../src/lib/valuationContext.js'
import { modelAllowsComparison, quoteAllowsComparison } from '../../src/lib/comparisonEligibility.js'
import { marginStress, continuationStress } from '../../src/lib/marginStress.js'
import { readRates } from '../../scripts/lib/policy-artifact.mjs'
import { legalMessages } from '../../src/i18n/legal-messages.js'
import { publishedRow } from '../../src/lib/watchlistView.js'

const root = process.cwd()
const archive = 'scripts/research/baseline-2026-12-29'
const archiveFiles = archive + '/files/public/data'
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const manifest = readJson(archive + '/manifest.json')
const baseline = readJson(archive + '/known-issue-and-reference-excerpt.json')
const baselineV4 = readJson(archive + '/files/public/data/intrinsic/v4.json')
const baselineSignals = readJson(archive + '/files/public/data/signals.json')
const currentV4 = readJson('public/data/intrinsic/v4.json')
const currentSignals = readJson('public/data/signals.json')
const rates = readRates(root, archiveFiles).rates

describe('frozen 2026-12-29 baseline', () => {
  it('keeps the committed bytes, universe and reference list that the review used', () => {
    expect(manifest.baselineCommit).toBe('36c005f99b4d1c8361860bbb29ee95a6f62715f6')
    expect(manifest.batch).toBe('c99f1480f3046715f38349378596d53f7444b1719675019c1c31e6680f82dd03')
    expect(manifest.policyHash).toBe('04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4')
    expect(Object.keys(baselineV4.entries)).toHaveLength(1119)
    expect(baseline.referenceRows).toHaveLength(42)
    expect(baselineSignals.summary.retainedSignals).toBe(42)
    for (const file of manifest.files) {
      const bytes = readFileSync(resolve(root, archive, 'files', file.path))
      expect(bytes.length, file.path).toBe(file.bytes)
      expect(sha256(bytes), file.path).toBe(file.sha256)
    }
    for (const excerpt of manifest.excerpts) {
      const bytes = readFileSync(resolve(root, excerpt.path))
      expect(sha256(bytes), excerpt.path).toBe(excerpt.sha256)
    }
  })

  it('reproduces the four wrong routes and IBKR books total equity as if it were common book', () => {
    const routes = {
      'NASDAQ:BPOP': 'owner-funding-consistent',
      'NASDAQ:WTFC': 'owner-funding-consistent',
      'NYSE:RJF': 'owner-funding-consistent',
      'NASDAQ:UBSI': 'owner-funding-consistent',
      'NASDAQ:IBKR': 'residual-income',
      'NYSE:ELV': 'owner-funding-consistent',
      'NYSE:VICI': 'owner-funding-consistent',
      'NYSE:ELS': 'owner-funding-consistent',
    }
    for (const symbol of KNOWN_FACT_ISSUE_SYMBOLS) {
      const raw = readJson(archive + '/files/public/data/' + symbol.replace(':', '-') + '.json')
      const prepared = standardizeStock(raw)
      const old = publishedValue(prepared, { rates, generatedAt: '2026-12-29' })
      expect(old.status).toBe('ok')
      expect(old.inputs.valuationPath).toBe(routes[symbol])
      expect(old.inputs.pointEstimateAllowed).toBe(true)
      expect(Number.isFinite(old.value)).toBe(true)
      const saved = baselineV4.entries[symbol]
      expect(saved.value).toBe(old.value)
      expect(saved.status).toBe('ok')
      expect(saved.inputs.pointEstimateAllowed).toBe(true)
    }
    const oldIbkr = baselineV4.entries['NASDAQ:IBKR']
    expect(oldIbkr.value).toBe(33.88)
    expect(oldIbkr.inputs.tangibleBook).toBe(46.0055)
    expect(oldIbkr.inputs.valuationPath).toBe('residual-income')
    expect(baselineSignals.lastQualified.rows.map((row) => row.symbol)).toEqual(expect.arrayContaining(['NASDAQ:BPOP', 'NASDAQ:WTFC', 'NYSE:RJF']))
  })

  it('records the IBKR equity-scope arithmetic without inventing a corrected target', () => {
    const facts = KNOWN_FACT_ISSUES['NASDAQ:IBKR'].sourceFacts
    expect(facts.totalStockholdersEquity + facts.noncontrollingInterests).toBe(facts.totalEquity)
    const bookFromTotalEquity = facts.totalEquity * 1_000_000 / facts.classASharesOutstanding
    const parentCommonBook = facts.totalStockholdersEquity * 1_000_000 / facts.classASharesOutstanding
    expect(bookFromTotalEquity).toBeCloseTo(45.96, 1)
    expect(parentCommonBook).toBeCloseTo(12.04, 1)
    // The old vendor per-share book sits near total equity divided by Class A shares.
    expect(Math.abs(46.0055 - bookFromTotalEquity)).toBeLessThan(0.1)
    expect(KNOWN_FACT_ISSUES['NASDAQ:IBKR'].pending).toContain('independently recompute')
  })
})

describe('publication withholding gate', () => {
  it('removes every amount and executable input but keeps quote and security identity', () => {
    for (const symbol of KNOWN_FACT_ISSUE_SYMBOLS) {
      const old = baselineV4.entries[symbol]
      const safe = withholdPublishedEntry(old, symbol)
      expect(safe.status).toBe('refused')
      expect(safe.value).toBeNull()
      expect(safe.band).toBeNull()
      expect(safe.terminalShare).toBeNull()
      expect(safe.cash).toBeNull()
      expect(safe.marginOfSafety).toBeNull()
      expect(safe.extendedBand).toBeUndefined()
      expect(safe.scenarioMarginOfSafety).toBeUndefined()
      expect(safe.comparisonStatus).toBeUndefined()
      expect(safe.reasons).toEqual(['KNOWN_FACT_ISSUE_WITHHELD'])
      expect(safe.inputs.model).toBe('withheld')
      expect(safe.inputs.pointEstimateAllowed).toBe(false)
      expect(safe.inputs.comparability).toBe('withheld')
      expect(safe.inputs.currency).toBe('USD')
      expect(safe.inputs.rate).toBeTruthy()
      for (const key of ['eps', 'base', 'growth', 'discountRate', 'tangibleBook', 'valuationPath', 'fundingRoe', 'levelRoe', 'valueDrivers', 'ownerCashBridge', 'costOfEquityDiagnostic']) {
        expect(safe.inputs[key], symbol + '.' + key).toBeUndefined()
      }
      expect(safe.price).toBe(old.price)
      expect(safe.name).toBe(old.name)
      expect(safe.withheld.issueId).toBe(KNOWN_FACT_ISSUES[symbol].id)
      expect(safe.withheld.evidence.length).toBeGreaterThan(0)
      expect(withholdPublishedEntry(safe, symbol)).toEqual(safe)
      expect(modelAllowsComparison(safe).eligible).toBe(false)
      expect(quoteAllowsComparison(safe).eligible).toBe(false)
      expect(buildPublishedContext(safe)).toBeNull()
      expect(marginStress(safe, safe.price)).toBeNull()
      expect(continuationStress(safe, safe.price)).toEqual([])
    }
  })

  it('also gates the raw publishedValue result and strips company valuation fields from stock records', () => {
    for (const symbol of KNOWN_FACT_ISSUE_SYMBOLS) {
      const raw = readJson(archive + '/files/public/data/' + symbol.replace(':', '-') + '.json')
      const prepared = standardizeStock(raw)
      const old = publishedValue(prepared, { rates, generatedAt: '2026-12-29' })
      const safe = withholdPublishedValue(old, symbol)
      expect(safe.status).toBe('refused')
      expect(safe.value).toBeNull()
      expect(safe.inputs.eps).toBeUndefined()
      expect(safe.withheld.issueId).toBe(KNOWN_FACT_ISSUES[symbol].id)
      const masked = maskWithheldStock(prepared.stock, symbol)
      expect(masked.price).toBe(prepared.stock.price)
      expect(masked.company).toBe(prepared.stock.company)
      expect(masked.currency).toBe(prepared.stock.currency)
      expect(masked.quote_as_of).toBe(prepared.stock.quote_as_of)
      for (const key of ['ttm_eps', 'ttm_eps_nri', 'free_cash_flow_per_share', 'tangible_book', 'earnings_base', 'cash_base', 'earning_growth_10y', 'cashflow_growth_10y', 'eps_period', 'predictability', 'cashflow_basis', 'financial_institution', 'growth_refused', 'quote_reverse']) {
        expect(masked[key], symbol + '.' + key).toBeUndefined()
      }
      expect(masked.publicationWithheld.issueId).toBe(KNOWN_FACT_ISSUES[symbol].id)
      expect(maskWithheldFinancials({ annual: [{ eps_without_nri: 1 }] }, symbol)).toBeNull()
      expect(maskWithheldChart([{ date: '2026', value: 1 }], symbol)).toEqual([])
    }
    const unrelated = { symbol: 'AAPL', exchange_: 'NASDAQ', price: '$ 1', ttm_eps: 2, financials: { annual: [] } }
    expect(maskWithheldStock(unrelated, 'NASDAQ:AAPL')).toBe(unrelated)
    expect(maskWithheldFinancials({ annual: [] }, 'NASDAQ:AAPL')).toEqual({ annual: [] })
  })

  it('publishes safe records and no reference rows for them', () => {
    let valued = 0
    let refused = 0
    let withheld = 0
    for (const entry of Object.values(currentV4.entries)) {
      if (entry.status === 'ok') valued++
      else refused++
      if (entry.withheld) {
        withheld++
        expect(entry.status).toBe('refused')
        expect(entry.value).toBeNull()
        expect(entry.band).toBeNull()
        expect(entry.cash).toBeNull()
        expect(entry.marginOfSafety).toBeNull()
        expect(entry.inputs.model).toBe('withheld')
        expect(entry.reasons).toContain('KNOWN_FACT_ISSUE_WITHHELD')
        expect(entry.extendedBand).toBeUndefined()
        expect(entry.scenarioMarginOfSafety).toBeUndefined()
      }
    }
    expect(withheld).toBe(KNOWN_FACT_ISSUE_SYMBOLS.length)
    expect(currentV4.coverage.valued).toBe(valued)
    expect(currentV4.coverage.refused).toBe(refused)
    expect(currentV4.coverage.reasons.KNOWN_FACT_ISSUE_WITHHELD).toBe(KNOWN_FACT_ISSUE_SYMBOLS.length)
    expect(currentV4.coverage.models.withheld).toBe(KNOWN_FACT_ISSUE_SYMBOLS.length)
    expect(currentSignals.state).toBe('paused')
    expect(currentSignals.rows).toEqual([])
    expect(currentSignals.reference).toMatchObject({ kind: 'recomputed-reference', notApprovalRecord: true })
    expect(currentSignals.summary.retainedSignals).toBe(currentSignals.lastQualified.rows.length)
    for (const symbol of KNOWN_FACT_ISSUE_SYMBOLS) {
      expect(currentSignals.lastQualified.rows.some((row) => row.symbol === symbol)).toBe(false)
    }
    expect(currentSignals.summary.signals).toBe(0)
    expect(currentSignals.summary.retainedSignals).toBeLessThan(42)
  })

  it('shows withheld records as unavailable in watchlist and compare rows', () => {
    for (const symbol of KNOWN_FACT_ISSUE_SYMBOLS) {
      const entry = currentV4.entries[symbol]
      const view = publishedRow({
        name: entry.name, price: entry.price, asOf: entry.asOf, currency: 'USD', pe: null, pb: null,
      }, entry, (key) => key)
      expect(view.fairValue).toBeNull()
      expect(view.mos).toBeNull()
      expect(view.pointEstimateAllowed).toBe(false)
      expect(view.comparisonEligible).toBe(false)
      expect(view.comparisonLabel).toBe('policy_refused_title')
      expect(view.policyNote).toContain('reason_KNOWN_FACT_ISSUE_WITHHELD')
      expect(view.pe).toBeNull()
      expect(view.pb).toBeNull()
    }
  })
})

describe('version-aware range and cash copy', () => {
  it('describes the v4 main range without cash and keeps the old v3 meaning separate', () => {
    for (const locale of ['zh-hans', 'en-us']) {
      const copy = legalMessages[locale]
      expect(copy.valuation_band_note_v3).toContain(locale === 'zh-hans' ? '盈利基数' : 'earnings base')
      expect(copy.valuation_band_note).toContain(locale === 'zh-hans' ? '不是概率或置信区间' : 'not a probability or confidence interval')
      expect(copy.valuation_band_note).toContain(locale === 'zh-hans' ? '现金估值只作单独对照' : 'separate cross-check')
      expect(copy.warning_CASH_MIDPOINT_v4).toContain(locale === 'zh-hans' ? '不再把现金并入主区间' : 'no longer includes cash')
      expect(copy.reason_KNOWN_FACT_ISSUE_WITHHELD).toBeTruthy()
    }
  })
})

describe('known issue registry', () => {
  it('keeps the required evidence fields for every withheld security', () => {
    expect(KNOWN_FACT_ISSUE_SYMBOLS).toEqual(['NASDAQ:BPOP', 'NASDAQ:WTFC', 'NYSE:RJF', 'NASDAQ:UBSI', 'NASDAQ:IBKR', 'NYSE:ELV', 'NYSE:VICI', 'NYSE:ELS'])
    for (const symbol of KNOWN_FACT_ISSUE_SYMBOLS) {
      const issue = KNOWN_FACT_ISSUES[symbol]
      expect(issue.symbol).toBe(symbol)
      expect(['routing', 'equity-scope', 'model-applicability']).toContain(issue.category)
      expect(['withheld-pending-source-rebuild', 'withheld-pending-model-evidence']).toContain(issue.status)
      expect(['2026-12-29', '2026-12-30']).toContain(issue.discoveredAt)
      expect(issue.affectedFields.length).toBeGreaterThan(10)
      expect(issue.relatedListings.length).toBeGreaterThan(0)
      expect(issue.evidence.length).toBeGreaterThanOrEqual(2)
      for (const item of issue.evidence) expect(item.url).toMatch(/^https:\/\/(www\.sec\.gov|data\.sec\.gov)\//)
      expect(issue.pending.length).toBeGreaterThan(20)
    }
  })
})
