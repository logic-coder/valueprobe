import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { canonicalV4ResearchPanelHash, canonicalV4ResearchUniverseHash, validateV4ResearchPanel, V4_RESEARCH_V3_POLICY_SHA256, v4ResearchSecurityIdentityHash } from '../../scripts/research/v4-research-data-contract.mjs'
import { v4ResearchProtocolHash, V4_RESEARCH_PROTOCOL } from '../../scripts/research/v4-research-protocol.mjs'
import {
  buildV4ResearchTrainingRows, buildV4ResearchValidation, clusterBootstrapMeanLowerBound,
  evaluateV4ResearchPromotion, fitPredictions, summarizePredictions, summarizeV4SafetyMarginFeasibility, validateV4ResearchArtifact, validateV4ResearchRiskBudget, walkForward,
} from '../../scripts/research/v4-research-validation-lib.mjs'

const asOf = '2015-10-30'
const membershipEvidence = { source: 'synthetic-index', observedAt: '2010-01-01', availableAt: '2010-02-01' }
const securities = [{ cik: 1, ticker: 'TEST', exchange: 'NYSE', startDate: '2010-01-01', endDate: null, selectionReason: 'active', membershipEvidence }]
const universeHash = canonicalV4ResearchUniverseHash(securities)
const universe = {
  asOf, universeHash, universeFrozenAt: `${asOf}T23:59:59Z`, selectionSource: 'synthetic',
  includesDelistings: true, delistingCoverage: { reviewed: true, source: 'synthetic' },
  pointInTimeMembershipEvidence: { source: 'synthetic', snapshotAt: asOf, availableAt: asOf, hash: 'a'.repeat(64) }, securities,
}
const roleValues = {
  'net-income': 'income', 'earnings-per-share': 'eps', 'weighted-shares': 'weightedShares', 'ending-shares': 'shares',
  'book-value': 'equity', goodwill: 'goodwill', intangibles: 'intangibles', 'opening-book-value': 'openingEquity',
  'operating-cash-flow': 'ocf', 'capital-expenditure': 'capex', depreciation: 'depreciation',
  'share-based-compensation': 'sbc', 'nonoperating-gain': 'nonoperatingGain', revenue: 'revenue',
  'operating-income': 'operatingIncome', 'dividends-per-share': 'dividendsPerShare',
}
const roleUnits = { 'earnings-per-share': 'USD/share', 'dividends-per-share': 'USD/share', 'weighted-shares': 'shares', 'ending-shares': 'shares' }
const requiredRoles = {
  epsSeries: ['net-income', 'earnings-per-share', 'weighted-shares', 'ending-shares'],
  baseYears: ['net-income', 'earnings-per-share', 'opening-book-value', 'operating-cash-flow', 'capital-expenditure', 'ending-shares', 'depreciation', 'share-based-compensation', 'nonoperating-gain', 'operating-income', 'dividends-per-share', 'book-value', 'goodwill', 'intangibles'],
  revenueChecks: ['revenue', 'ending-shares', 'earnings-per-share'], observations: ['operating-cash-flow', 'capital-expenditure', 'ending-shares'],
  epsObservations: ['earnings-per-share', 'ending-shares'], outcomeAudit: ['earnings-per-share', 'ending-shares', 'operating-cash-flow', 'capital-expenditure'],
}
function attachInputEvidence (row, roleSet, values = {}) {
  row.unitReconciled = true
  row.unitReasons = []
  row.unitAudit = {
    currency: 'USD', targetBasis: 'decision-date-common-share',
    eps: { rawUnit: 'USD/shares', targetUnit: 'USD/share', reconciled: true, value: row.eps ?? row.val ?? null },
    weightedShares: { rawUnit: 'shares', targetUnit: 'shares', reconciled: true, value: row.weightedShares ?? null },
    endingShares: { rawUnit: 'shares', targetUnit: 'shares', reconciled: true, value: row.shares ?? null },
  }
  const sourceValues = { ...Object.fromEntries(Object.entries(roleValues).map(([role, field]) => [role, row[field]])), 'earnings-per-share': row.eps ?? row.val, ...values }
  row.inputEvidence = requiredRoles[roleSet].map((role) => {
    const value = sourceValues[role] ?? null
    const targetUnit = roleUnits[role] ?? 'USD'
    return {
      inputRole: role, status: value === null ? 'missing' : 'reported', rawUnit: targetUnit, targetUnit,
      shareBasis: 'decision-date-common-share', rawValue: value, value, targetValue: value,
      source: value === null ? null : 'synthetic', periodStart: row.periodStart,
      periodEnd: role === 'opening-book-value' ? `${Number(row.fy) - 1}-12-31` : row.periodEnd,
      acceptedAt: value === null ? null : row.availableAt, effectiveAt: value === null ? null : row.availableAt,
      availabilityReasons: value === null ? ['V4_RESEARCH_FACT_MISSING'] : [],
    }
  })
  return row
}
const fact = (fy, availableAt, roleSet = 'epsSeries', values = {}) => attachInputEvidence({ fy, val: 2, periodStart: `${fy}-01-01`, periodEnd: `${fy}-12-31`, availableAt, decisionAt: '2015-02-01', membershipEvidence, source: 'synthetic' }, roleSet, { 'net-income': 20, 'weighted-shares': 10, 'ending-shares': 10, ...values })
const base = (fy) => attachInputEvidence({
  ...fact(fy, `${fy + 1}-02-01`), ocf: 100 + (fy - 2011) * 20, capex: 20, shares: 10,
  depreciation: 10, sbc: 1, operatingIncome: 50, income: 20, openingEquity: 100,
}, 'baseYears')
const observation = (fy) => attachInputEvidence({ fy, periodStart: `${fy}-01-01`, periodEnd: `${fy}-12-31`, ocf: 100 + (fy - 2011) * 20, capex: 20, shares: 10, availableAt: `${fy + 1}-02-01`, source: 'synthetic' }, 'observations')
const shiftWeekday = (value, direction) => {
  const shifted = new Date(`${value}T00:00:00Z`)
  do shifted.setUTCDate(shifted.getUTCDate() + direction)
  while ([0, 6].includes(shifted.getUTCDay()))
  return shifted.toISOString().slice(0, 10)
}
const calendarDays = (left, right) => (Date.parse(left) - Date.parse(right)) / 86400000
const forecast = (fy, value) => {
  const decisionAt = `${fy + 1}-02-01`
  const entryAt = shiftWeekday(decisionAt, -1)
  return {
    fy, decisionAt, entryAt, membershipEvidence, policyVersion: 'v3', policySha256: V4_RESEARCH_V3_POLICY_SHA256,
    status: 'ok', value, band: { low: value - 1, high: value + 1 }, cashProxy: value, cashProxyMethod: 'v3-eps-base-times-one-plus-growth',
    marketInputsSha256: 'a'.repeat(64), reasons: [], warnings: [], price: 10,
    quote: {
      price: 10, decisionAt, effectiveDate: decisionAt, selectionMode: 'prior-close', asOf: entryAt,
      nextTradingDay: shiftWeekday(entryAt, 1), quoteLagCalendarDays: calendarDays(decisionAt, entryAt), interval: 'daily',
      seriesSha256: 'c'.repeat(64), currency: 'USD', adjustment: 'none', source: 'synthetic',
      sourceUrl: 'https://example.test/fqt=0', unitAudit: { reconciled: true, price: 10, targetUnit: 'USD/ordinary-share' },
    },
    marginOfSafety: Math.round((value - 10) / 10 * 10000) / 100, marginAssessable: true, rate: null,
    valueUnit: 'USD/ordinary-share', financialCurrency: 'USD', shareBasis: 'decision-date-common-share',
    kernel: { base: value, growthPct: 5, discountRatePct: 10, terminalGrowthRatePct: 3, years: 10, yearsOfTerminalGrowth: 5, tangibleBook: null, baseUnit: 'USD/ordinary-share', growthUnit: 'percent-per-year', discountRateUnit: 'percent-per-year', terminalGrowthRateUnit: 'percent-per-year' },
  }
}
const company = {
  cik: 1, ticker: 'TEST', exchange: 'NYSE', industry: 'Technology', entryDate: '2015-01-30', decisionAt: '2015-02-01', entryAt: '2015-01-30', entryYear: 2015, status: 'eligible',
  entryShares: 10, entrySharesUnit: 'shares', entrySharesBasis: 'decision-date-common-share', entrySharesSource: 'synthetic-10-k', entrySharesAvailableAt: '2015-02-01', corporateActionAttribution: { status: 'resolved' },
  factsSha256: 'b'.repeat(64), lineage: { sourceFactsSha256: 'b'.repeat(64), transformations: ['synthetic'] },
  quoteSecurity: { cik: 1, ticker: 'TEST', exchange: 'NYSE', securityClass: 'common-stock', securityPath: 'ordinary-common', quoteCurrency: 'USD', financialCurrency: 'USD', adrRatio: 1, spinOffs: [] },
  epsSeries: [2011, 2012, 2013, 2014].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  baseYears: [2011, 2012, 2013, 2014].map(base),
  revenueChecks: [2011, 2012, 2013, 2014].map((fy) => attachInputEvidence({ ...fact(fy, `${fy + 1}-02-01`), revenue: 1000, shares: 10 }, 'revenueChecks')),
  observations: [2012, 2013, 2014, 2015].map(observation),
  epsObservations: [2012, 2013, 2014, 2015].map((fy) => fact(fy, `${fy + 1}-02-01`, 'epsObservations')),
  outcomeAudit: [2012, 2013, 2014, 2015].map((fy) => attachInputEvidence({ ...fact(fy, `${fy + 1}-02-01`), ocf: 100 + (fy - 2011) * 20, capex: 20, shares: 10 }, 'outcomeAudit')),
  v3Forecasts: [forecast(2013, 3), forecast(2014, 4)],
}
function bindCompanyIdentity (company) {
  Object.assign(company.quoteSecurity, { cik: company.cik, ticker: company.ticker, exchange: company.exchange })
  company.quoteSecurity.identitySha256 = v4ResearchSecurityIdentityHash(company.quoteSecurity)
  for (const row of company.v3Forecasts ?? []) {
    Object.assign(row, {
      cik: company.cik, ticker: company.ticker, exchange: company.exchange, securityClass: company.quoteSecurity.securityClass,
      securityPath: company.quoteSecurity.securityPath, adrRatio: company.quoteSecurity.adrRatio,
      securityIdentitySha256: company.quoteSecurity.identitySha256,
    })
    if (row.quote) Object.assign(row.quote, {
      cik: company.cik, ticker: company.ticker, exchange: company.exchange,
      securityIdentitySha256: company.quoteSecurity.identitySha256, security: structuredClone(company.quoteSecurity),
    })
  }
}
company.quoteSecurity.identitySha256 = v4ResearchSecurityIdentityHash(company.quoteSecurity)
bindCompanyIdentity(company)
const panel = { asOf, universeHash, universe, companies: [company] }

const riskBudget = {
  minimumPaired: 20, economicMargin: 0.02, maximumP90Regression: 0.05,
  intervalNonInferiorityMargin: 0.05, coverageTolerance: 0.15, maximumRefusalRate: 0.25,
  minimumSubgroupSize: 2, maximumSubgroupRegression: 0.05,
  safetyMargin: structuredClone(V4_RESEARCH_PROTOCOL.gates.risk.safetyMargin),
  engineering: { deterministicReplay: true, registeredReasonCodesOnly: true, zeroCriticalFindings: true, independentApproval: true, rollbackDrill: true },
  protocolHash: v4ResearchProtocolHash(),
  finalHoldout: { sealed: true, source: 'synthetic-holdout', universeHash: 'c'.repeat(64), panelSha256: 'd'.repeat(64) },
}

const reviewProtocol = structuredClone(V4_RESEARCH_PROTOCOL)
reviewProtocol.split.finalHoldout.sealed = true

describe('v4 research panel adapter and walk-forward validation', () => {
  it('builds per-share next-year cash targets from point-in-time annual rows', () => {
    const result = buildV4ResearchTrainingRows(panel)
    expect(validateV4ResearchPanel(panel)).toMatchObject({ valid: true, issues: [] })
    expect(result.skipped).toEqual([])
    expect(result.rows).toHaveLength(2)
    expect(result.rows[0]).toMatchObject({ earnings: 2, cash: 10, actual: 14, targetFy: 2014, v3: 3, v3FairValue: 3, decisionAt: '2014-02-01', entryAt: '2014-01-31', marginAssessable: true })
    expect(result.rows[1]).toMatchObject({ earnings: 2, cash: 12, actual: 16, targetFy: 2015, v3: 4, v3FairValue: 4, decisionAt: '2015-02-01', entryAt: '2015-01-30', marginAssessable: true })
    expect(result.coverage).toMatchObject({ forecasts: 2, published: 2, publicationRate: 1, pairedCashRows: 2, refused: 0, quoteMissing: 0, cashRowsWithoutQuote: 0, fallbacks: 2 })
  })

  it('skips a historical training row when its own decision has no actual quote', () => {
    const missing = structuredClone(panel)
    Object.assign(missing.companies[0].v3Forecasts[0], { entryAt: null, quote: null, price: null, marginOfSafety: null, marginAssessable: false })
    const result = buildV4ResearchTrainingRows(missing)
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0].targetFy).toBe(2015)
    expect(result.skipped).toContainEqual({ cik: 1, fy: 2013, reason: 'V4_RESEARCH_FACT_NOT_PIT' })
  })

  it('keeps v3 fair value separate from paired cash and retains refused forecasts', () => {
    const separated = structuredClone(panel)
    separated.companies[0].v3Forecasts[0].value = 99
    const result = buildV4ResearchTrainingRows(separated)
    expect(result.rows[0]).toMatchObject({ v3: 3, v3FairValue: 99 })
    const refused = structuredClone(panel)
    Object.assign(refused.companies[0].v3Forecasts[0], { status: 'refused', value: null, band: null, cashProxy: null, marginOfSafety: null, marginAssessable: false, reasons: ['NO_BASE'] })
    const refusedResult = buildV4ResearchTrainingRows(refused)
    expect(refusedResult.rows).toHaveLength(2)
    expect(refusedResult.rows[0].v3).toBeNull()
    expect(refusedResult.coverage).toMatchObject({ published: 1, refused: 1, pairedCashRows: 1 })
    expect(refusedResult.coverage.refusals[0].reasons).toEqual(['NO_BASE'])
  })

  it('counts missing quotes for refused forecasts and bases refusal coverage on v3 status', () => {
    const refused = structuredClone(panel)
    Object.assign(refused.companies[0].v3Forecasts.at(-1), { status: 'refused', value: null, band: null, cashProxy: null, marginOfSafety: null, marginAssessable: false, entryAt: null, quote: null, price: null, reasons: ['NO_BASE'] })
    Object.assign(refused.companies[0], { status: 'refused', reasons: ['NO_BASE'], entryAt: null, entryDate: null, observations: [], epsObservations: [], outcomeAudit: [] })
    const training = buildV4ResearchTrainingRows(refused)
    expect(training.coverage).toMatchObject({
      forecasts: 2, published: 1, refused: 1, quoteMissing: 1, v3RefusalRate: 0.5,
      publicationQuoteCounts: { publishedWithQuote: 1, publishedWithoutQuote: 0, refusedWithQuote: 0, refusedWithoutQuote: 1 },
    })
    const report = buildV4ResearchValidation(refused)
    expect(report.promotionCoverage).toMatchObject({ basis: 'latest-v3-forecast-per-company', universeCount: 1, publishedCount: 0, refusedCount: 1, refusalRate: 1, quoteMissingCount: 1 })
  })

  it('summarizes only rows with a published v3 comparator', () => {
    const summary = summarizePredictions([
      { issuer: 'paired', industry: 'Technology', decisionYear: 2015, entryYear: 2015, actual: 1, predictions: { v3: 2, symmetricBlend: 1 }, intervals: { v3: { low: 0, high: 3 }, symmetricBlend: { low: 0, high: 2 } } },
      { issuer: 'refused', industry: 'Technology', decisionYear: 2015, entryYear: 2015, actual: 100, predictions: { v3: null, symmetricBlend: 100 }, intervals: { symmetricBlend: { low: 99, high: 101 } } },
    ])
    expect(summary.v3.paired).toBe(1)
    expect(summary.symmetricBlend.paired).toBe(1)
  })

  it('purges old training outcomes and embargos recent decision years', () => {
    const rows = Array.from({ length: 11 }, (_, index) => ({
      issuer: String(index), industry: 'Technology', decisionYear: 2000 + index,
      earnings: 2, cash: 3, accrual: -1, actual: 3, v3: 2.5, split: 'development',
    }))
    const result = walkForward(rows, { minimumTrainingRows: 2, purgeYears: 1, embargoYears: 1 })
    const fold = result.folds.find((row) => row.year === 2004)
    expect(fold).toMatchObject({ status: 'scored', training: 3, test: 1 })
    expect(result.folds.find((row) => row.year === 2002).status).toBe('skipped')
  })

  it('fits intervals only from training residuals and keeps negative actuals', () => {
    const training = Array.from({ length: 20 }, (_, index) => ({
      issuer: String(index), industry: 'Technology', decisionYear: 2000, earnings: 2, cash: 4,
      accrual: -2, actual: index % 2 ? -1 : 5, v3: 3, split: 'development',
    }))
    const test = [{ issuer: 'test', ticker: 'T', industry: 'Technology', decisionYear: 2001, targetFy: 2002, split: 'holdout', actual: -1, earnings: 2, cash: 4, accrual: -2, v3: 3 }]
    const result = fitPredictions(training, test)
    expect(result.rows[0].actual).toBe(-1)
    expect(result.rows[0].intervals.symmetricBlend.low).not.toBeNull()
    expect(result.rows[0].intervals.symmetricBlend.high).not.toBeNull()
  })

  it('fails promotion closed without a scored holdout or risk budget', () => {
    expect(validateV4ResearchRiskBudget(null)).toContain('V4_RESEARCH_RISK_BUDGET_MISSING')
    expect(validateV4ResearchRiskBudget({ ...riskBudget, protocolHash: '0'.repeat(64) })).toContain('V4_RESEARCH_RISK_BUDGET_MISSING')
    expect(validateV4ResearchRiskBudget({ ...riskBudget, safetyMargin: { ...riskBudget.safetyMargin, economicMargin: 0.9 } })).toContain('V4_RESEARCH_RISK_BUDGET_MISSING')
    const predictions = [{ issuer: '1', industry: 'Technology', decisionYear: 2015, actual: 1, predictions: { v3: 2, symmetricBlend: 1 }, intervals: { v3: { low: 0, high: 3 }, symmetricBlend: { low: 0, high: 2 } } }]
    const result = evaluateV4ResearchPromotion({ predictions, dataContract: { valid: true, reasons: [] }, riskBudget, holdoutSealed: false, holdoutScored: false, universeCount: 1, refusedCount: 0 })
    expect(result.promoted).toBe(false)
    expect(result.blockers).toContain('V4_RESEARCH_HOLDOUT_NOT_SCORED')
    expect(result.blockers).toContain('V4_RESEARCH_SAMPLE_INSUFFICIENT')
  })

  it('passes every predeclared empirical gate without treating a pending review as a failed gate', () => {
    const predictions = Array.from({ length: 30 }, (_, index) => {
      const actual = index % 5 - 2
      return {
        issuer: String(index), industry: index % 2 ? 'Technology' : 'Financials', decisionYear: 2015, entryYear: 2015, actual,
        predictions: { v3: actual + 2, symmetricBlend: actual },
        intervals: {
          v3: { low: index % 5 === 0 ? actual + 1 : actual - 1, high: index % 5 === 0 ? actual + 2 : actual + 1 },
          symmetricBlend: { low: index % 5 === 0 ? actual + 1 : actual - 1, high: index % 5 === 0 ? actual + 2 : actual + 1 },
        },
      }
    })
    predictions.push(...Array.from({ length: 10 }, (_, index) => ({
      issuer: `unpaired-${index}`, industry: 'Technology', decisionYear: 2015, actual: 0,
      predictions: { symmetricBlend: 1000 }, intervals: { symmetricBlend: { low: 999, high: 1001 } },
    })))
    const result = evaluateV4ResearchPromotion({ predictions, dataContract: { valid: true, reasons: [] }, riskBudget, holdoutSealed: true, holdoutScored: true, universeCount: 40, refusedCount: 0, protocol: reviewProtocol })
    expect(result.promoted).toBe(false)
    expect(result.blockers).toEqual([])
    expect(result.eligibleForIndependentReview).toBe(true)
    expect(result.checks.primaryImprovement).toBeGreaterThan(0)
    expect(result.checks.bootstrap.lower95).toBeGreaterThan(0)
    expect(clusterBootstrapMeanLowerBound([1, 2, 3], ['a', 'a', 'b']).lower95).not.toBeNull()
    const pendingBudget = { ...riskBudget, engineering: { ...riskBudget.engineering, independentApproval: false } }
    expect(validateV4ResearchRiskBudget(pendingBudget)).toEqual([])
    const pendingReview = evaluateV4ResearchPromotion({ predictions, dataContract: { valid: true, reasons: [] }, riskBudget: pendingBudget, holdoutSealed: true, holdoutScored: true, universeCount: 40, refusedCount: 0, protocol: reviewProtocol })
    expect(pendingReview.blockers).toEqual([])
    expect(pendingReview.eligibleForIndependentReview).toBe(true)
  })

  it('rejects missing interval bounds instead of awarding full coverage', () => {
    const predictions = Array.from({ length: 30 }, (_, index) => ({
      issuer: String(index), industry: 'Technology', decisionYear: 2015, actual: index % 5 - 2,
      predictions: { v3: index % 5, symmetricBlend: index % 5 - 2 },
      intervals: { v3: { low: -10, high: 10 }, symmetricBlend: { low: null, high: null } },
    }))
    const result = evaluateV4ResearchPromotion({ predictions, dataContract: { valid: true, reasons: [] }, riskBudget, holdoutSealed: true, holdoutScored: true, universeCount: 30, refusedCount: 0, protocol: reviewProtocol })
    expect(result.blockers).toContain('V4_RESEARCH_INTERVAL_REGRESSION')
  })

  it('enforces the artifact contract and never allows implicit promotion', () => {
    const legacy = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/pit-panel-2015-expanded.json'), 'utf8'))
    const report = buildV4ResearchValidation(legacy)
    expect(validateV4ResearchArtifact(report).valid).toBe(true)
    expect(validateV4ResearchArtifact({ ...report, promoted: true }).issues).toContain('V4_RESEARCH_ENGINEERING_GATE_FAILED')
    expect(validateV4ResearchArtifact({ ...report, release: { ...report.release, preview: { enabled: true } } }).issues).toContain('V4_RESEARCH_ENGINEERING_GATE_FAILED')
    expect(validateV4ResearchArtifact({ ...report, protocolHash: '0'.repeat(64) }).issues).toContain('V4_RESEARCH_DATA_LINEAGE_MISSING')
  })

  it('counts only complete positive safety-margin signals as feasible before scoring', () => {
    const fixed = structuredClone(company)
    fixed.split = 'final-holdout'
    fixed.decisionAt = asOf
    fixed.entryShares = 10
    fixed.corporateActionAttribution = { status: 'resolved' }
    fixed.v3Forecasts = [{ ...forecast(2014, 3), decisionAt: asOf, entryAt: asOf, marginOfSafety: 25, marginAssessable: true }]
    Object.assign(fixed, { entryAt: asOf, entryDate: asOf })
    Object.assign(fixed.v3Forecasts[0].quote, { decisionAt: asOf, effectiveDate: asOf, asOf, nextTradingDay: shiftWeekday(asOf, 1), quoteLagCalendarDays: 0 })
    fixed.observations = Array.from({ length: 10 }, (_, index) => ({ ...observation(2016 + index), periodEnd: `${2016 + index}-12-31` }))
    const incomplete = structuredClone(fixed)
    incomplete.cik = 2
    incomplete.ticker = 'INCOMPLETE'
    incomplete.observations = incomplete.observations.slice(0, 9)
    const result = summarizeV4SafetyMarginFeasibility({ companies: [fixed, incomplete] })
    expect(result).toMatchObject({ positiveSignals: 2, resolvedSignals: 1, unresolvedSignals: 1, minimumRequired: 7, shortfall: 6, meetsMinimum: false })
    expect(result.unresolved[0]).toMatchObject({ ticker: 'INCOMPLETE', outcomeYears: 9 })
    const gap = structuredClone(fixed)
    gap.observations[1].periodStart = '2017-01-31'
    const gapResult = summarizeV4SafetyMarginFeasibility({ companies: [gap] })
    expect(gapResult).toMatchObject({ positiveSignals: 1, resolvedSignals: 0, unresolvedSignals: 1 })
    expect(gapResult.unresolved[0]).toMatchObject({ ticker: 'TEST', outcomeYears: 10 })
  })

  it('keeps the fixed holdout unscored when its locked signal minimum is infeasible', () => {
    const frozen = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/v4-final-holdout-panel-2016.json'), 'utf8'))
    const development = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/v4-research-panel-2015.json'), 'utf8'))
    const report = buildV4ResearchValidation(development, { holdoutPanel: frozen })
    expect(report.finalHoldout).toMatchObject({
      sealed: false,
      scored: false,
      rows: 0,
      safetyMarginFeasibility: null,
    })
    expect(report.promotion.blockers).toContain('V4_RESEARCH_HOLDOUT_NOT_SCORED')
    const kroger = frozen.companies.find((row) => row.ticker === 'KR')
    expect(kroger.observations).toHaveLength(10)
    expect(kroger.observations[0]).toMatchObject({ fy: 2016, periodEnd: '2017-01-28' })
    expect(kroger.observations.at(-1)).toMatchObject({ fy: 2025, periodEnd: '2026-01-31' })
  })

  it('blocks replacement when the sealed ten-year comparison is underpowered', () => {
    const read = (path) => JSON.parse(readFileSync(resolve(process.cwd(), path), 'utf8'))
    const development = read('scripts/research/v4-research-panel-2015.json')
    const holdout = read('scripts/research/v4-final-holdout-panel-2016.json')
    const budget = read('scripts/research/v4-research-risk-budget.json')
    const report = buildV4ResearchValidation(development, {
      holdoutPanel: holdout,
      riskBudget: { ...budget, engineering: Object.fromEntries(Object.keys(budget.engineering).map((key) => [key, true])) },
      scoreTenYearHoldout: () => ({ candidate: 'symmetricBlend', passed: false, power: { paired: 17, minimumPaired: 20, powered: false } }),
    })
    expect(report.finalHoldout).toMatchObject({ sealed: true, scored: true, tenYearSafetyMargin: { blocking: true } })
    expect(report.status).toBe('blocked')
    expect(report.promotion.blockers).toContain('V4_RESEARCH_SAMPLE_INSUFFICIENT')
    expect(report.promotion.blockers).toContain('V4_RESEARCH_PRIMARY_MARGIN_NOT_MET')
  })

  it('requires issuer-disjoint and decision-period-disjoint hash-sealed holdouts', () => {
    const independentHoldout = () => {
      const holdout = structuredClone(panel)
      holdout.asOf = '2016-10-30'
      holdout.universe.asOf = holdout.asOf
      holdout.universe.universeFrozenAt = `${holdout.asOf}T23:59:59Z`
      holdout.universe.pointInTimeMembershipEvidence.snapshotAt = holdout.asOf
      holdout.universe.securities = [{ cik: 2, ticker: 'HOLDOUT', exchange: 'NYSE', startDate: '2010-01-01', endDate: null, selectionReason: 'holdout', membershipEvidence }]
      holdout.universe.universeHash = canonicalV4ResearchUniverseHash(holdout.universe.securities)
      holdout.universeHash = holdout.universe.universeHash
      const shifted = structuredClone(company)
      shifted.cik = 2
      shifted.ticker = 'HOLDOUT'
      shifted.entryDate = holdout.asOf
      shifted.entryYear = 2016
      shifted.baseYears = [2013, 2014, 2015].map((fy) => ({ ...base(fy), decisionAt: '2016-02-01' }))
      shifted.epsSeries = [2013, 2014, 2015].map((fy) => ({ ...fact(fy, `${fy + 1}-02-01`), decisionAt: '2016-02-01' }))
      shifted.revenueChecks = [2013, 2014, 2015].map((fy) => attachInputEvidence({ ...fact(fy, `${fy + 1}-02-01`), revenue: 1000, shares: 10, decisionAt: '2016-02-01' }, 'revenueChecks'))
      shifted.observations = [observation(2016)]
      shifted.epsObservations = [fact(2016, '2017-02-01')]
      shifted.outcomeAudit = [attachInputEvidence({ ...fact(2016, '2017-02-01'), ocf: 120, capex: 20, shares: 10 }, 'outcomeAudit')]
      shifted.v3Forecasts = [forecast(2015, 4)]
      shifted.entryAt = shifted.v3Forecasts[0].entryAt
      shifted.entryDate = shifted.entryAt
      bindCompanyIdentity(shifted)
      holdout.companies = [shifted]
      holdout.source = 'synthetic-independent-holdout'
      return holdout
    }
    const seal = (holdout) => ({
      ...riskBudget,
      finalHoldout: { sealed: true, source: holdout.source, universeHash: holdout.universeHash, panelSha256: canonicalV4ResearchPanelHash(holdout) },
    })
    const holdout = independentHoldout()
    const sealedBudget = seal(holdout)
    const sealed = buildV4ResearchValidation(panel, { riskBudget: sealedBudget, holdoutPanel: holdout })
    expect(validateV4ResearchPanel(holdout).issues).toEqual([])
    expect(sealed.holdoutDiagnostics.skipped).toEqual([])
    expect(sealed.dataContract.issues).toEqual([])
    expect(buildV4ResearchTrainingRows(holdout).rows).toHaveLength(1)
    expect(sealed.holdoutDiagnostics.rows).toBe(1)
    expect(sealed.finalHoldout.independence.developmentDecisionRange).toEqual(['2014-02-01', '2015-02-01'])
    expect(sealed.finalHoldout.independence.holdoutDecisionRange).toEqual(['2016-02-01', '2016-02-01'])
    expect(sealed.finalHoldout).toMatchObject({ sealed: true, independence: { independent: true, overlappingIssuers: [], disjointDecisionPeriods: true } })
    expect(sealed.finalHoldout.rows).toBe(1)
    expect(sealed.finalHoldout).toMatchObject({ oneYearScored: true, scored: false, tenYearSafetyMargin: null })
    expect(sealed.promotion.blockers).toContain('V4_RESEARCH_HOLDOUT_NOT_SCORED')
    const relabeled = { ...sealed, status: 'eligible-for-independent-review',
      finalHoldout: { ...sealed.finalHoldout, scored: true }, promotion: { ...sealed.promotion, blockers: [] } }
    expect(validateV4ResearchArtifact(relabeled).issues).toContain('V4_RESEARCH_HOLDOUT_NOT_SCORED')

    const overlappingIssuer = independentHoldout()
    overlappingIssuer.companies[0].cik = 1
    bindCompanyIdentity(overlappingIssuer.companies[0])
    overlappingIssuer.universe.securities[0].cik = 1
    overlappingIssuer.universe.universeHash = canonicalV4ResearchUniverseHash(overlappingIssuer.universe.securities)
    overlappingIssuer.universeHash = overlappingIssuer.universe.universeHash
    const issuerOverlap = buildV4ResearchValidation(panel, { riskBudget: seal(overlappingIssuer), holdoutPanel: overlappingIssuer })
    expect(issuerOverlap.finalHoldout.independence.overlappingIssuers).toEqual(['1'])
    expect(issuerOverlap.finalHoldout.sealed).toBe(false)

    const refusedOverlap = independentHoldout()
    const refused = { ...structuredClone(refusedOverlap.companies[0]), cik: 1, ticker: 'REFUSED', status: 'refused', reasons: ['V4_RESEARCH_INPUT_MISSING'] }
    bindCompanyIdentity(refused)
    refusedOverlap.companies.push(refused)
    refusedOverlap.universe.securities.push({ cik: 1, ticker: 'REFUSED', exchange: 'NYSE', startDate: '2010-01-01', endDate: null, selectionReason: 'refused-overlap', membershipEvidence })
    refusedOverlap.universe.universeHash = canonicalV4ResearchUniverseHash(refusedOverlap.universe.securities)
    refusedOverlap.universeHash = refusedOverlap.universe.universeHash
    const refusedIssuerOverlap = buildV4ResearchValidation(panel, { riskBudget: seal(refusedOverlap), holdoutPanel: refusedOverlap })
    expect(refusedIssuerOverlap.holdoutDiagnostics.rows).toBe(1)
    expect(refusedIssuerOverlap.finalHoldout.independence.overlappingIssuers).toEqual(['1'])
    expect(refusedIssuerOverlap.finalHoldout.sealed).toBe(false)

    const overlappingTime = independentHoldout()
    overlappingTime.companies[0].v3Forecasts[0].decisionAt = '2015-02-01'
    const timeOverlap = buildV4ResearchValidation(panel, { riskBudget: seal(overlappingTime), holdoutPanel: overlappingTime })
    expect(timeOverlap.finalHoldout.independence.disjointDecisionPeriods).toBe(false)
    expect(timeOverlap.finalHoldout.sealed).toBe(false)

    const embeddedOnly = buildV4ResearchValidation(panel, { riskBudget: sealedBudget })
    expect(embeddedOnly.finalHoldout.sealed).toBe(false)
    expect(embeddedOnly.promotion.blockers).toContain('V4_RESEARCH_HOLDOUT_NOT_SCORED')

    const swapped = buildV4ResearchValidation(panel, {
      riskBudget: { ...sealedBudget, finalHoldout: { ...sealedBudget.finalHoldout, panelSha256: '0'.repeat(64) } },
      holdoutPanel: holdout,
    })
    expect(swapped.finalHoldout.sealed).toBe(false)
    expect(swapped.promotion.blockers).toContain('V4_RESEARCH_HOLDOUT_NOT_SCORED')
  })

  it('reports the legacy survivor panel as blocked rather than validating it', () => {
    const legacy = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/pit-panel-2015-expanded.json'), 'utf8'))
    const report = buildV4ResearchValidation(legacy)
    expect(report.status).toBe('blocked')
    expect(report.promoted).toBe(false)
    expect(report.summary).toBeNull()
    expect(report.dataContract.reasons).toContain('V4_RESEARCH_PIT_UNIVERSE_MISSING')
  })
})
