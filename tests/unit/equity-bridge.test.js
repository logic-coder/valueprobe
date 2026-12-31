import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildEquityBridge, equityBridgeFromFacts } from '../../src/lib/equityBridge.js'

const fixture = JSON.parse(readFileSync('scripts/research/v4-evidence/ibkr-equity-bridge-facts-2026-12-30.json', 'utf8'))
const baseline = JSON.parse(readFileSync('scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json', 'utf8'))
const intangibles = { ...fixture.components.intangibles, value: 52_000_000 }
const components = {
  preferredStock: fixture.components.preferredStock,
  goodwill: fixture.components.goodwill,
  intangibles,
}
const sourceUrl = (row) => 'https://www.sec.gov/Archives/edgar/data/1381197/' + row.accn.replace(/-/g, '') + '/ibkr-20251231.htm'
const optionsFor = (overrides = {}) => {
  const { components: componentOverrides, ...rest } = overrides
  return {
    symbol: fixture.symbol, issuer: fixture.issuer, cik: fixture.cik, currency: fixture.currency,
    decisionDate: '2026-12-30', shareEvidence: fixture.shareEvidence,
    components: { ...components, ...(componentOverrides || {}) }, sourceUrl, ...rest,
  }
}
const bridgeFor = (facts, overrides = {}) => equityBridgeFromFacts(facts, optionsFor(overrides))
const ibkrBridge = (overrides = {}) => bridgeFor(fixture.companyfacts, overrides)

const directInput = {
  periodEnd: '2025-12-31', decisionDate: '2026-12-30', currency: 'USD',
  parentEquity: { value: 1000, status: 'reported', unit: 'USD' },
  totalEquity: { value: 1300, status: 'reported', unit: 'USD' },
  noncontrollingInterest: { value: 300, status: 'reported', unit: 'USD' },
  preferredStock: { value: 0, status: 'reported', unit: 'USD' },
  goodwill: { value: 0, status: 'reported-zero', unit: 'USD' },
  intangibles: { value: 0, status: 'reported-zero', unit: 'USD' },
  shares: { basis: 'period-end-outstanding', asOf: '2025-12-31', periodEnd: '2025-12-31', exact: true, classes: [{ name: 'common', shares: 100, economicRights: 'common' }] },
  eps: { commonNetIncome: 100, weightedAverageDilutedShares: 100, reportedDilutedEps: 1 },
}
const direct = (overrides = {}) => buildEquityBridge({ ...directInput, ...overrides })
const sharesWith = (overrides = {}) => ({ ...directInput.shares, ...overrides })

describe('B2 source-aware equity bridge (candidate/shadow layer)', () => {
  it('reproduces the IBKR first-filed parent common equity while leaving tangible book unresolved', () => {
    const bridge = ibkrBridge()
    expect(bridge.periodEnd).toBe('2025-12-31')
    expect(bridge.status).toBe('book-complete-tangible-pending')
    expect(bridge.bookStatus).toBe('complete-with-date-disclosure')
    expect(bridge.tangibleStatus).toBe('pending-source-scope')
    expect(bridge.pointEstimateReady).toBe(false)
    expect(bridge.parentEquity).toBe(5_363_000_000)
    expect(bridge.parentEquityBasis).toBe('reported-parent-equity')
    expect(bridge.totalEquity).toBe(20_472_000_000)
    expect(bridge.noncontrollingInterest).toBe(15_109_000_000)
    expect(bridge.preferredStock).toBe(0)
    expect(bridge.parentCommonEquity).toBe(5_363_000_000)
    expect(bridge.parentCommonBookPerShare).toBeCloseTo(12.0398, 4)
    expect(bridge.parentTangibleCommonEquity).toBeNull()
    expect(bridge.parentTangibleBookPerShare).toBeNull()
    expect(bridge.intangibleDeduction).toBeNull()
    expect(bridge.goodwillDeduction).toBe(0)
    expect(bridge.reconciliation).toMatchObject({ difference: 0, status: 'reconciled' })
    expect(bridge.reasons).toContain('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(bridge.tangibleRange).toMatchObject({ lowPerShare: 11.923, highPerShare: 12.0398 })
    expect(bridge.tangibleRange.basis).toMatch(/diagnostic bound only/)
    expect(bridge.shares).toMatchObject({ status: 'exact', count: 445_439_858, basis: 'cover-date-outstanding', asOf: '2026-02-23', periodMatched: false, dateAfterPeriodEnd: true })
    expect(bridge.shares.classes.map((item) => [item.name, item.shares, item.economicRights])).toEqual([
      ['Class A common stock', 445_439_458, 'common'],
      ['Class B common stock', 400, 'common'],
    ])
    expect(bridge.shares.split).toMatchObject({ factor: 4, applied: false, sourceShares: 445_439_858, adjustedShares: 445_439_858, recordDate: '2025-06-16' })
    expect(bridge.eps).toMatchObject({ commonNetIncome: 984_000_000, weightedAverageDilutedShares: 443_859_546, reportedDilutedEps: 2.22, calculatedDilutedEps: 2.2169, status: 'reconciled' })
    expect(bridge.sources.parentEquity.accession).toBe('0001381197-26-000062')
    expect(bridge.sources.parentEquity.tag).toBe('StockholdersEquity')
    expect(bridge.sources.totalEquity.tag).toBe('StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest')
    expect(bridge.sources.nci.tag).toBe('MinorityInterest')
    expect(bridge.sources.parentEquity.url).toBe('https://www.sec.gov/Archives/edgar/data/1381197/000138119726000062/ibkr-20251231.htm')
    expect(bridge.facts.intangibles.value).toBe(52_000_000)
    expect(bridge.facts.preferredStock).toBeNull()
    expect(bridge.facts.goodwill).toBeNull()
    expect(bridge.facts.parentEquity.accession).toBe('0001381197-26-000062')
    expect(bridge.facts.parentEquity.form).toBe('10-K')
    expect(bridge.unitIssues).toEqual([])
  })

  it('reproduces the old IBKR $46.0055 as total equity less intangibles over diluted average shares, not parent common book', () => {
    const bridge = ibkrBridge()
    const old = baseline.entries['NASDAQ:IBKR']
    expect(old.value).toBe(33.88)
    expect(old.inputs.tangibleBook).toBe(46.0055)
    expect(old.inputs.valuationPath).toBe('residual-income')
    expect((bridge.totalEquity - 52_000_000) / bridge.eps.weightedAverageDilutedShares).toBeCloseTo(46.0055, 4)
    expect(bridge.parentCommonBookPerShare).toBeCloseTo(12.0398, 4)
    expect(bridge.parentCommonBookPerShare).not.toBeCloseTo(old.inputs.tangibleBook, 1)
  })

  it('prefers the first-filed 10-K by default and can select a later filing explicitly', () => {
    const amended = structuredClone(fixture.companyfacts)
    amended.facts['us-gaap'].StockholdersEquity.units.USD.push({
      val: 5_400_000_000, end: '2025-12-31', filed: '2026-03-31', accn: '9999999999-99-000001', form: '10-K/A', fy: 2025, fp: 'FY',
    })
    const first = bridgeFor(amended)
    expect(first.parentEquity).toBe(5_363_000_000)
    expect(first.facts.parentEquity.accession).toBe('0001381197-26-000062')
    expect(first.facts.parentEquity.filedAt).toBe('2026-02-27')
    const latest = bridgeFor(amended, { selection: 'latest-filed' })
    expect(latest.parentEquity).toBe(5_400_000_000)
    expect(latest.facts.parentEquity.accession).toBe('9999999999-99-000001')
    expect(latest.facts.parentEquity.form).toBe('10-K/A')
    expect(latest.facts.parentEquity.filedAt).toBe('2026-03-31')
    expect(latest.pointEstimateReady).toBe(false)
  })

  it('uses facts and share bases available on the decision date, including pre-split historical values', () => {
    const before = bridgeFor(fixture.companyfacts, { decisionDate: '2026-02-26', shareEvidence: null })
    expect(before.periodEnd).toBe('2024-12-31')
    expect(before.parentEquity).toBe(4_280_000_000)
    const available = bridgeFor(fixture.companyfacts, { decisionDate: '2026-02-27' })
    expect(available.periodEnd).toBe('2025-12-31')
    const fy2024First = bridgeFor(fixture.companyfacts, { periodEnd: '2024-12-31', shareEvidence: null })
    expect(fy2024First.parentEquity).toBe(4_280_000_000)
    expect(fy2024First.eps).toMatchObject({ commonNetIncome: 755_000_000, weightedAverageDilutedShares: 109_002_938, reportedDilutedEps: 6.93, status: 'reconciled' })
    expect(fy2024First.shares.status).toBe('missing')
    const fy2024Latest = bridgeFor(fixture.companyfacts, { periodEnd: '2024-12-31', shareEvidence: null, selection: 'latest-filed' })
    expect(fy2024Latest.eps).toMatchObject({ commonNetIncome: 755_000_000, weightedAverageDilutedShares: 436_011_752, reportedDilutedEps: 1.73, status: 'reconciled' })
  })

  it('keeps direct parent equity when the total-equity history is longer or parent equity is the only missing piece', () => {
    const shorterParent = structuredClone(fixture.companyfacts)
    const parentRows = shorterParent.facts['us-gaap'].StockholdersEquity.units.USD
    parentRows.splice(0, parentRows.length, ...parentRows.filter((row) => row.end === '2025-12-31'))
    const bridge = equityBridgeFromFacts(shorterParent, optionsFor())
    expect(bridge.parentEquity).toBe(5_363_000_000)
    expect(bridge.totalEquity).toBe(20_472_000_000)
    expect(bridge.parentCommonBookPerShare).toBeCloseTo(12.0398, 4)
    const totalOnly = structuredClone(fixture.companyfacts)
    delete totalOnly.facts['us-gaap'].StockholdersEquity
    const derived = bridgeFor(totalOnly)
    expect(derived.parentEquity).toBe(5_363_000_000)
    expect(derived.parentEquityBasis).toBe('derived-total-less-nci')
    expect(derived.parentCommonEquity).toBe(5_363_000_000)
    expect(derived.tangibleStatus).toBe('pending-source-scope')
    expect(derived.pointEstimateReady).toBe(false)
    const noNci = structuredClone(fixture.companyfacts)
    delete noNci.facts['us-gaap'].MinorityInterest
    const withoutNci = bridgeFor(noNci)
    expect(withoutNci.parentEquity).toBe(5_363_000_000)
    expect(withoutNci.noncontrollingInterest).toBeNull()
    expect(withoutNci.reconciliation).toBeNull()
    expect(withoutNci.tangibleStatus).toBe('pending-source-scope')
    expect(withoutNci.reasons).toContain('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(withoutNci.pointEstimateReady).toBe(false)
    const noParentOrNci = structuredClone(noNci)
    delete noParentOrNci.facts['us-gaap'].StockholdersEquity
    const totalWithoutNci = bridgeFor(noParentOrNci)
    expect(totalWithoutNci.parentEquity).toBeNull()
    expect(totalWithoutNci.parentCommonBookPerShare).toBeNull()
    expect(totalWithoutNci.reasons).toContain('PARENT_EQUITY_UNAVAILABLE')
    expect(totalWithoutNci.pointEstimateReady).toBe(false)
  })

  it('subtracts preferred stock once from direct parent equity with NCI present and reaches a reconciled point-eligible case', () => {
    const bridge = direct({
      preferredStock: { value: 100, status: 'reported', unit: 'USD' },
      goodwill: { value: 50, status: 'reported', unit: 'USD', scope: 'parent' },
      intangibles: { value: 20, status: 'reported', unit: 'USD', scope: 'parent' },
    })
    expect(bridge.parentCommonEquity).toBe(900)
    expect(bridge.parentCommonBookPerShare).toBe(9)
    expect(bridge.parentTangibleCommonEquity).toBe(830)
    expect(bridge.parentTangibleBookPerShare).toBe(8.3)
    expect(bridge.reconciliation).toMatchObject({ totalEquity: 1300, parentEquity: 1000, noncontrollingInterest: 300, difference: 0, status: 'reconciled' })
    expect(bridge.status).toBe('complete')
    expect(bridge.pointEstimateReady).toBe(true)
    const missingPreferred = direct({ preferredStock: { status: 'missing', value: null, unit: 'USD' } })
    expect(missingPreferred.parentCommonEquity).toBeNull()
    expect(missingPreferred.parentCommonBookPerShare).toBeNull()
    expect(missingPreferred.reasons).toContain('PREFERRED_EQUITY_EVIDENCE_MISSING')
    expect(missingPreferred.pointEstimateReady).toBe(false)
    const missingGoodwill = direct({ goodwill: { status: 'missing', value: null, unit: 'USD' } })
    expect(missingGoodwill.parentTangibleCommonEquity).toBeNull()
    expect(missingGoodwill.tangibleStatus).toBe('pending-source-scope')
    expect(missingGoodwill.reasons).toContain('GOODWILL_EVIDENCE_MISSING')
    expect(missingGoodwill.pointEstimateReady).toBe(false)
  })

  it('requires an explicit parent-scope or NCI allocation for goodwill and intangibles', () => {
    const allocatedGoodwill = direct({
      goodwill: { value: 100, status: 'reported', unit: 'USD', scope: 'consolidated' },
      nciShareOfGoodwill: 25,
    })
    expect(allocatedGoodwill.goodwillDeduction).toBe(75)
    expect(allocatedGoodwill.parentTangibleCommonEquity).toBe(925)
    expect(allocatedGoodwill.pointEstimateReady).toBe(true)
    const unallocatedGoodwill = direct({
      goodwill: { value: 100, status: 'reported', unit: 'USD', scope: 'consolidated' },
    })
    expect(unallocatedGoodwill.goodwillDeduction).toBeNull()
    expect(unallocatedGoodwill.parentTangibleCommonEquity).toBeNull()
    expect(unallocatedGoodwill.reasons).toContain('GOODWILL_NCI_ALLOCATION_UNVERIFIED')
    expect(unallocatedGoodwill.pointEstimateReady).toBe(false)
    const allocatedIntangibles = direct({
      intangibles: { value: 100, status: 'reported', unit: 'USD', scope: 'consolidated' },
      nciShareOfIntangibles: 25,
    })
    expect(allocatedIntangibles.intangibleDeduction).toBe(75)
    expect(allocatedIntangibles.parentTangibleCommonEquity).toBe(925)
    expect(allocatedIntangibles.pointEstimateReady).toBe(true)
    const unallocatedIntangibles = direct({
      intangibles: { value: 100, status: 'reported', unit: 'USD', scope: 'consolidated' },
    })
    expect(unallocatedIntangibles.intangibleDeduction).toBeNull()
    expect(unallocatedIntangibles.reasons).toContain('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
    expect(unallocatedIntangibles.pointEstimateReady).toBe(false)
  })

  it('uses only exact outstanding common shares for book value and flags dated or unsupported share evidence', () => {
    const weighted = direct({ shares: sharesWith({ basis: 'weighted-average', classes: [{ name: 'weighted-average diluted', shares: 120, economicRights: 'common' }] }) })
    expect(weighted.shares.status).toBe('not-outstanding')
    expect(weighted.shares.count).toBeNull()
    expect(weighted.parentCommonBookPerShare).toBeNull()
    expect(weighted.pointEstimateReady).toBe(false)
    const unknownBasis = direct({ shares: sharesWith({ basis: undefined }) })
    expect(unknownBasis.shares.status).toBe('basis-unverified')
    expect(unknownBasis.shares.count).toBeNull()
    expect(unknownBasis.pointEstimateReady).toBe(false)
    const stale = direct({ shares: sharesWith({ asOf: '2024-12-31' }) })
    expect(stale.shares.status).toBe('not-current')
    expect(stale.shares.periodMatched).toBe(false)
    expect(stale.bookStatus).toBe('incomplete')
    expect(stale.pointEstimateReady).toBe(false)
    const cover = direct({ shares: sharesWith({ basis: 'cover-date-outstanding', asOf: '2026-02-23' }) })
    expect(cover.shares.status).toBe('exact')
    expect(cover.shares.dateAfterPeriodEnd).toBe(true)
    expect(cover.bookStatus).toBe('complete-with-date-disclosure')
    expect(cover.pointEstimateReady).toBe(false)
    const withPreferredClass = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 100, economicRights: 'common' }, { name: 'preferred', shares: 25, economicRights: 'preferred' }] }) })
    expect(withPreferredClass.shares.count).toBe(100)
    expect(withPreferredClass.shares.excludedPreferredClasses).toEqual(['preferred'])
    expect(withPreferredClass.pointEstimateReady).toBe(true)
    const tracking = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 100, economicRights: 'common' }, { name: 'tracking', shares: 50, economicRights: 'tracking' }] }) })
    expect(tracking.shares.status).toBe('rights-unverified')
    expect(tracking.shares.count).toBeNull()
    expect(tracking.pointEstimateReady).toBe(false)
    const invalid = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 0, economicRights: 'common' }] }) })
    expect(invalid.shares.status).toBe('invalid')
    expect(invalid.pointEstimateReady).toBe(false)
    const unclassified = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 100 }] }) })
    expect(unclassified.shares.status).toBe('rights-unverified')
    expect(unclassified.pointEstimateReady).toBe(false)
  })

  it('does not borrow stale companyfacts share tags or use weighted-average EPS shares as the book denominator', () => {
    const noShares = ibkrBridge({ shareEvidence: null })
    expect(noShares.shares.status).toBe('missing')
    expect(noShares.shares.count).toBeNull()
    expect(noShares.parentCommonBookPerShare).toBeNull()
    expect(noShares.eps.weightedAverageDilutedShares).toBe(443_859_546)
    expect(noShares.pointEstimateReady).toBe(false)
    expect(noShares.parentEquity).toBe(5_363_000_000)
  })

  it('applies a split factor at most once and records whether the source was pre- or post-split', () => {
    const split = { factor: 4, shareCountBasis: 'pre-split', recordDate: '2025-06-16' }
    const pre = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 100, economicRights: 'common' }], split }) })
    expect(pre.shares.count).toBe(400)
    expect(pre.shares.sourceCount).toBe(100)
    expect(pre.shares.split).toMatchObject({ factor: 4, applied: true, sourceShares: 100, adjustedShares: 400 })
    expect(pre.parentCommonBookPerShare).toBe(2.5)
    const post = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 400, economicRights: 'common' }], split: { ...split, shareCountBasis: 'post-split' } }) })
    expect(post.shares.count).toBe(400)
    expect(post.shares.split.applied).toBe(false)
    expect(post.parentCommonBookPerShare).toBe(2.5)
    const unknown = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 100, economicRights: 'common' }], split: { ...split, shareCountBasis: 'unknown' } }) })
    expect(unknown.shares.status).toBe('split-basis-unverified')
    expect(unknown.shares.count).toBeNull()
    expect(unknown.pointEstimateReady).toBe(false)
    const invalidFactor = direct({ shares: sharesWith({ classes: [{ name: 'common', shares: 100, economicRights: 'common' }], split: { factor: 0, shareCountBasis: 'pre-split' } }) })
    expect(invalidFactor.shares.status).toBe('split-basis-unverified')
    expect(ibkrBridge().shares.split).toMatchObject({ factor: 4, applied: false, sourceShares: 445_439_858, adjustedShares: 445_439_858 })
  })

  it('blocks unit mismatches, negative components and an unreconciled diluted EPS check', () => {
    const unitMismatch = direct({ parentEquity: { value: 1000, status: 'reported', unit: 'EUR' } })
    expect(unitMismatch.unitIssues).toEqual([{ component: 'parentEquity', unit: 'EUR', expected: 'USD' }])
    expect(unitMismatch.reasons).toContain('COMPONENT_UNIT_MISMATCH')
    expect(unitMismatch.pointEstimateReady).toBe(false)
    const negativePreferred = direct({ preferredStock: { value: -100, status: 'reported', unit: 'USD' } })
    expect(negativePreferred.parentCommonEquity).toBeNull()
    expect(negativePreferred.reasons).toContain('PREFERRED_EQUITY_NEGATIVE')
    expect(negativePreferred.pointEstimateReady).toBe(false)
    const negativeParent = direct({ parentEquity: { value: -100, status: 'reported', unit: 'USD' } })
    expect(negativeParent.parentEquity).toBeNull()
    expect(negativeParent.reasons).toContain('NEGATIVE_EQUITY_COMPONENT')
    expect(negativeParent.pointEstimateReady).toBe(false)
    const negativeNci = direct({ totalEquity: { value: 990, status: 'reported', unit: 'USD' }, noncontrollingInterest: { value: -10, status: 'reported', unit: 'USD' } })
    expect(negativeNci.reasons).toContain('NEGATIVE_EQUITY_COMPONENT')
    expect(negativeNci.pointEstimateReady).toBe(false)
    const mismatched = structuredClone(fixture.companyfacts)
    for (const row of mismatched.facts['us-gaap'].EarningsPerShareDiluted.units['USD/shares']) {
      if (row.end === '2025-12-31' && row.form === '10-K') row.val = 2.5
    }
    const badEps = bridgeFor(mismatched)
    expect(badEps.eps.status).toBe('mismatch')
    expect(badEps.reasons).toContain('EPS_DILUTED_RECONCILIATION_MISMATCH')
    expect(badEps.pointEstimateReady).toBe(false)
  })

  it('uses annual-duration EPS and share facts, ignores quarterly duplicates, and flags conflicting annual values', () => {
    const withQuarterly = structuredClone(fixture.companyfacts)
    const us = withQuarterly.facts['us-gaap']
    us.EarningsPerShareDiluted.units['USD/shares'].push({ val: 0.25, start: '2025-10-01', end: '2025-12-31', filed: '2026-02-27', accn: '0001381197-26-000062', form: '10-K', fy: 2025, fp: 'Q4' })
    us.WeightedAverageNumberOfDilutedSharesOutstanding.units.shares.push({ val: 10_000_000, start: '2025-10-01', end: '2025-12-31', filed: '2026-02-27', accn: '0001381197-26-000062', form: '10-K', fy: 2025, fp: 'Q4' })
    us.NetIncomeLossAvailableToCommonStockholdersBasic.units.USD.push({ val: 10_000_000, start: '2025-10-01', end: '2025-12-31', filed: '2026-02-27', accn: '0001381197-26-000062', form: '10-K', fy: 2025, fp: 'Q4' })
    const clean = bridgeFor(withQuarterly)
    expect(clean.eps).toMatchObject({ commonNetIncome: 984_000_000, weightedAverageDilutedShares: 443_859_546, reportedDilutedEps: 2.22, status: 'reconciled' })
    expect(clean.factIssues).toEqual([])
    const conflicted = structuredClone(fixture.companyfacts)
    conflicted.facts['us-gaap'].EarningsPerShareDiluted.units['USD/shares'].push({ val: 2.5, start: '2025-01-01', end: '2025-12-31', filed: '2026-02-27', accn: '9999999999-99-000009', form: '10-K', fy: 2025, fp: 'FY' })
    const conflict = bridgeFor(conflicted)
    expect(conflict.factIssues).toContain('FACT_CONFLICT:EarningsPerShareDiluted:2025-12-31')
    expect(conflict.eps.status).toBe('conflict')
    expect(conflict.reasons).toContain('FACT_CONFLICT:EarningsPerShareDiluted:2025-12-31')
    expect(conflict.pointEstimateReady).toBe(false)
  })

  it('checks basic and diluted EPS pairings and tolerates only the disclosed per-share rounding scale', () => {
    const eps = {
      commonNetIncome: 2_365_000_000, commonNetIncomeDiluted: 2_365_000_000,
      weightedAverageBasicShares: 194_800_000, weightedAverageDilutedShares: 198_300_000,
      reportedBasicEps: 12.13, reportedDilutedEps: 11.91,
    }
    const rounded = buildEquityBridge({ ...directInput, eps })
    expect(rounded.eps.checks.basic.status).toBe('reconciled')
    expect(rounded.eps.checks.diluted.status).toBe('reconciled')
    expect(rounded.eps.checks.diluted.tolerance).toBeCloseTo(0.0596, 4)
    expect(rounded.eps.status).toBe('reconciled')
    const wrong = buildEquityBridge({ ...directInput, eps: { ...eps, reportedDilutedEps: 11.5 } })
    expect(wrong.eps.checks.basic.status).toBe('reconciled')
    expect(wrong.eps.checks.diluted.status).toBe('mismatch')
    expect(wrong.eps.status).toBe('mismatch')
    const basicOnly = buildEquityBridge({ ...directInput, eps: { commonNetIncome: 100, weightedAverageBasicShares: 100, reportedBasicEps: 1 } })
    expect(basicOnly.eps.status).toBe('reconciled')
  })

  it('keeps source-reviewed balance overrides opt-in and consumes redeemable NCI placement only when enabled', () => {
    const overrideComponents = {
      parentEquity: { status: 'reported', value: 5_300_000_000, unit: 'USD' },
      totalEquity: { status: 'reported', value: 20_000_000_000, unit: 'USD' },
      noncontrollingInterest: { status: 'reported', value: 14_700_000_000, unit: 'USD' },
    }
    const legacy = ibkrBridge({ components: overrideComponents })
    expect(legacy.parentEquity).toBe(5_363_000_000)
    expect(legacy.totalEquity).toBe(20_472_000_000)
    expect(legacy.noncontrollingInterest).toBe(15_109_000_000)
    const overridden = ibkrBridge({ sourceOverrides: true, components: overrideComponents })
    expect(overridden).toMatchObject({ parentEquity: 5_300_000_000, totalEquity: 20_000_000_000, noncontrollingInterest: 14_700_000_000 })
    expect(overridden.reconciliation).toMatchObject({ totalEquity: 20_000_000_000, parentEquity: 5_300_000_000, noncontrollingInterest: 14_700_000_000, difference: 0, status: 'reconciled' })
    expect(overridden.facts.parentEquity.value).toBe(5_363_000_000)
    expect(overridden.facts.totalEquity.value).toBe(20_472_000_000)
    expect(overridden.facts.nci.value).toBe(15_109_000_000)
    const withRedeemable = structuredClone(fixture.companyfacts)
    const filing = withRedeemable.facts['us-gaap'].StockholdersEquity.units.USD.find((row) => row.end === '2025-12-31')
    withRedeemable.facts['us-gaap'].RedeemableNoncontrollingInterestEquityCarryingAmount = { units: { USD: [{ val: 125_000_000, end: '2025-12-31', filed: filing.filed, accn: filing.accn, form: filing.form }] } }
    const redeemableComponent = { status: 'reported', value: 125_000_000, unit: 'USD', placement: 'outside-parent-equity' }
    const defaultClaim = bridgeFor(withRedeemable, { components: { redeemableNoncontrollingInterest: redeemableComponent } })
    expect(defaultClaim.otherClaimsStatus).toBe('unplaced')
    expect(defaultClaim.reasons).toContain('REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED')
    const placedClaim = bridgeFor(withRedeemable, { sourceOverrides: true, components: { redeemableNoncontrollingInterest: redeemableComponent } })
    expect(placedClaim.otherClaimsStatus).toBe('placed')
    expect(placedClaim.reasons).not.toContain('REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED')
    expect(placedClaim.reasons).toContain('REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_RECORDED')
  })

  it('adjusts EPS numerators for a supplied participating-share allocation without changing the default path', () => {
    const eps = {
      commonNetIncome: 2_646_959_000, commonNetIncomeDiluted: 2_646_959_000,
      weightedAverageBasicShares: 46_316_000, weightedAverageDilutedShares: 46_483_000,
      reportedBasicEps: 56.23, reportedDilutedEps: 56.03,
    }
    const before = buildEquityBridge({ ...directInput, eps })
    expect(before.eps.status).toBe('mismatch')
    expect(before.eps.participatingShareAllocation).toBeUndefined()
    expect(before.eps.checks.basic.numerator).toBe(2_646_959_000)
    const after = buildEquityBridge({ ...directInput, eps: { ...eps, participatingShareAllocation: 42_424_000 } })
    expect(after.eps).toMatchObject({ status: 'reconciled', participatingShareAllocation: 42_424_000, commonNetIncome: 2_646_959_000, commonNetIncomeAllocated: 2_604_535_000, commonNetIncomeDilutedAllocated: 2_604_535_000 })
    expect(after.eps.checks.basic.numerator).toBe(2_604_535_000)
    expect(after.eps.checks.diluted.numerator).toBe(2_604_535_000)
    expect(after.eps.checks.basic.status).toBe('reconciled')
    expect(after.eps.checks.diluted.status).toBe('reconciled')
    expect(before.pointEstimateReady).toBe(false)
    expect(after.pointEstimateReady).toBe(true)
  })
})
