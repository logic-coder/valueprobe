import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { membershipAtDecision } from '../../scripts/research/build-v4-research-panel.mjs'
import { canonicalV4ResearchPanelHash, canonicalV4ResearchUniverseHash, validateV4ResearchPanel, validateV4ResearchPitFacts, validateV4ResearchUniverse } from '../../scripts/research/v4-research-data-contract.mjs'

const asOf = '2015-10-30'
const membershipEvidence = { source: 'synthetic-index', observedAt: '2010-01-01', availableAt: '2010-02-01' }
const securities = [
  { cik: 1, ticker: 'LIVE', exchange: 'NYSE', startDate: '2010-01-01', endDate: null, selectionReason: 'active-member', membershipEvidence },
  { cik: 2, ticker: 'DEAD', exchange: 'NYSE', startDate: '2010-01-01', endDate: '2017-01-01', selectionReason: 'delisted-after-entry', membershipEvidence },
]
const universeHash = canonicalV4ResearchUniverseHash(securities)
const universe = {
  asOf, universeHash, universeFrozenAt: `${asOf}T23:59:59Z`, selectionSource: 'synthetic-historical-index',
  includesDelistings: true,
  delistingCoverage: { reviewed: true, source: 'synthetic-delisting-feed' },
  pointInTimeMembershipEvidence: { source: 'synthetic-index-snapshot', snapshotAt: asOf, availableAt: asOf, hash: 'a'.repeat(64) },
  securities,
}
const fact = (fy, availableAt) => ({ fy, val: 2, periodStart: `${fy}-01-01`, periodEnd: `${fy}-12-31`, availableAt, decisionAt: '2015-02-01', membershipEvidence, source: 'synthetic-10-k' })
const v3Forecast = { fy: 2014, decisionAt: '2015-02-01', effectiveAt: '2015-02-01', quoteSelectionMode: 'prior-close', membershipEvidence, policyVersion: 'v3', status: 'ok', value: 4, band: { low: 3, high: 5 }, cashProxy: 3, cashProxyMethod: 'v3-eps-base-times-one-plus-growth', marketInputsSha256: 'a'.repeat(64), reasons: [], warnings: [], price: null, quote: null, marginOfSafety: null, marginAssessable: false, rate: null }
const company = (cik, ticker) => ({
  cik, ticker, industry: 'Technology', entryDate: asOf, decisionAt: '2015-02-01', entryYear: 2015, status: 'eligible',
  entryShares: 10, entrySharesSource: 'synthetic-10-k', entrySharesAvailableAt: '2015-02-01', corporateActionAttribution: { status: 'resolved' },
  factsSha256: 'b'.repeat(64),
  quoteSecurity: { securityPath: 'ordinary-common', quoteCurrency: 'USD', financialCurrency: 'USD', adrRatio: 1, spinOffs: [] },
  lineage: { sourceFactsSha256: 'b'.repeat(64), transformations: ['synthetic-fixture'] },
  epsSeries: Array.from({ length: 10 }, (_, index) => fact(2005 + index, `${2006 + index}-02-01`)),
  baseYears: [2013, 2014].map((fy) => ({ ...fact(fy, `${fy + 1}-02-01`), ocf: 10, capex: 3 })),
  revenueChecks: [2013, 2014].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  observations: [2016].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  epsObservations: [2016].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  outcomeAudit: [2016].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  v3Forecasts: [v3Forecast],
})
const panel = { asOf, universeHash, universe, companies: [company(1, 'LIVE'), company(2, 'DEAD')] }

describe('v4 research point-in-time data contract', () => {
  it('accepts a frozen universe with post-entry delistings and complete lineage', () => {
    expect(validateV4ResearchUniverse(universe).valid).toBe(true)
    expect(validateV4ResearchPanel(panel).valid).toBe(true)
  })

  it('allows an earlier membership observation but rejects future filing availability', () => {
    const delayedDecision = structuredClone(universe)
    delayedDecision.asOf = '2015-10-31'
    delayedDecision.pointInTimeMembershipEvidence.snapshotAt = '2015-10-30'
    expect(validateV4ResearchUniverse(delayedDecision, { asOf: delayedDecision.asOf }).valid).toBe(true)
    delayedDecision.pointInTimeMembershipEvidence.availableAt = '2015-11-01'
    expect(validateV4ResearchUniverse(delayedDecision, { asOf: delayedDecision.asOf }).reasons).toContain('V4_RESEARCH_PIT_UNIVERSE_MISSING')
  })

  it('hashes panel contents independently of object key order', () => {
    const reordered = { companies: panel.companies, universe, universeHash, asOf }
    expect(canonicalV4ResearchPanelHash(reordered)).toBe(canonicalV4ResearchPanelHash(panel))
    expect(canonicalV4ResearchPanelHash({ ...panel, asOf: '2015-10-31' })).not.toBe(canonicalV4ResearchPanelHash(panel))
  })

  it('rejects survivor-only and hash-mismatched universes', () => {
    expect(validateV4ResearchUniverse({ ...universe, includesDelistings: false }).reasons).toContain('V4_RESEARCH_PIT_UNIVERSE_MISSING')
    expect(validateV4ResearchUniverse({ ...universe, universeHash: 'c'.repeat(64) }).reasons).toContain('V4_RESEARCH_DATA_LINEAGE_MISSING')
  })

  it('requires membership evidence to match the observed membership date', () => {
    const missing = structuredClone(universe)
    delete missing.securities[0].membershipEvidence
    expect(validateV4ResearchUniverse(missing).reasons).toContain('V4_RESEARCH_DATA_LINEAGE_MISSING')
    const mismatched = structuredClone(universe)
    mismatched.securities[0].membershipEvidence.observedAt = '2010-01-02'
    expect(validateV4ResearchUniverse(mismatched).reasons).toContain('V4_RESEARCH_DATA_LINEAGE_MISSING')
  })

  it('uses the latest roster filed by the decision date and drops removed members', () => {
    expect(membershipAtDecision(1403161, '2013-12-26')).toBeNull()
    expect(membershipAtDecision(1403161, '2013-12-28')?.membershipEvidence).toMatchObject({ observedAt: '2013-10-31', availableAt: '2013-12-28', acceptedLocalAt: '2013-12-27T16:38:53' })
    expect(membershipAtDecision(30554, '2018-09-06')).toBeNull()
  })

  it('rejects future inputs but allows post-entry outcome availability', () => {
    const leaked = structuredClone(panel)
    leaked.companies[0].baseYears[0].availableAt = '2016-02-01'
    expect(validateV4ResearchPanel(leaked).reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
    expect(validateV4ResearchPanel(panel).valid).toBe(true)
  })

  it('rejects future-filed membership and decision-date quote leakage', () => {
    const futureMembership = structuredClone(panel)
    futureMembership.companies[0].baseYears[0].membershipEvidence.availableAt = '2015-03-01'
    expect(validateV4ResearchPanel(futureMembership).reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
    const futureQuote = structuredClone(panel)
    futureQuote.companies[0].v3Forecasts[0].price = 10
    futureQuote.companies[0].v3Forecasts[0].quote = { price: 10, decisionAt: '2015-02-01', effectiveDate: '2015-02-01', selectionMode: 'prior-close', asOf: '2015-02-02', nextTradingDay: '2015-02-03', quoteLagCalendarDays: 1, interval: 'daily', seriesSha256: 'c'.repeat(64), currency: 'USD', adjustment: 'none', source: 'synthetic', sourceUrl: 'https://example.test/fqt=0', unitAudit: { reconciled: true, price: 10, targetUnit: 'USD/ordinary-share' } }
    futureQuote.companies[0].v3Forecasts[0].marginAssessable = true
    expect(validateV4ResearchPanel(futureQuote).reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
  })

  it('retains refused v3 rows without numeric fair value or paired cash output', () => {
    const refused = structuredClone(panel)
    Object.assign(refused.companies[0].v3Forecasts[0], { status: 'refused', value: 4, band: { low: 3, high: 5 }, cashProxy: 3, reasons: ['NO_BASE'] })
    expect(validateV4ResearchPanel(refused).reasons).toContain('V4_RESEARCH_INPUT_MISSING')
    Object.assign(refused.companies[0].v3Forecasts[0], { value: null, band: null, cashProxy: null })
    expect(validateV4ResearchPanel(refused).valid).toBe(true)
  })

  it('rejects missing outcome availability and incomplete lineage', () => {
    const missing = structuredClone(panel)
    delete missing.companies[0].observations[0].availableAt
    expect(validateV4ResearchPanel(missing).reasons).toContain('V4_RESEARCH_DATA_LINEAGE_MISSING')
    const noLineage = structuredClone(panel)
    delete noLineage.companies[0].lineage
    expect(validateV4ResearchPanel(noLineage).reasons).toContain('V4_RESEARCH_DATA_LINEAGE_MISSING')
  })

  it('accepts pre-entry outcomes as training labels but rejects leaked post-entry outcomes', () => {
    const training = structuredClone(panel)
    training.companies[0].observations.unshift(fact(2014, '2015-02-01'))
    expect(validateV4ResearchPanel(training).valid).toBe(true)
    training.companies[0].observations.find((row) => row.fy === 2016).availableAt = '2015-01-31'
    expect(validateV4ResearchPanel(training).reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
  })

  it('allows historical comparison mode without a margin and rejects false assessability', () => {
    const historical = structuredClone(panel)
    Object.assign(historical.companies[0].v3Forecasts[0], {
      status: 'ok', comparisonStatus: 'historical', quote: { price: 10, decisionAt: '2015-02-01', effectiveDate: '2015-02-01', selectionMode: 'prior-close', asOf: '2015-01-30', nextTradingDay: '2015-02-02', quoteLagCalendarDays: 2, interval: 'daily', seriesSha256: 'c'.repeat(64), currency: 'USD', adjustment: 'none', source: 'synthetic', sourceUrl: 'https://example.test/fqt=0', unitAudit: { reconciled: true, price: 10, targetUnit: 'USD/ordinary-share' } },
      price: 10, marginOfSafety: null, marginAssessable: false,
    })
    expect(validateV4ResearchPanel(historical).valid).toBe(true)
    historical.companies[0].v3Forecasts[0].marginAssessable = true
    expect(validateV4ResearchPanel(historical).reasons).toContain('V4_RESEARCH_INPUT_MISSING')
  })

  it('retains explicitly unreconciled rows as refused audit evidence', () => {
    const audited = structuredClone(panel)
    Object.assign(audited.companies[0].baseYears[0], {
      unitReconciled: false,
      unitReasons: ['V4_RESEARCH_UNIT_UNRECONCILED'],
      unitAudit: {
        targetBasis: 'decision-date-common-share',
        eps: { rawUnit: 'USD/shares' },
        weightedShares: { rawUnit: 'shares' },
        endingShares: { rawUnit: 'shares' },
      },
      shares: null,
    })
    expect(validateV4ResearchPanel(audited).valid).toBe(true)
    delete audited.companies[0].baseYears[0].unitReasons
    expect(validateV4ResearchPanel(audited).reasons).toContain('V4_RESEARCH_UNIT_UNRECONCILED')
  })

  it('rejects fixed-decision outcomes whose fiscal period ends before the decision', () => {
    const fixed = structuredClone(panel)
    fixed.asOf = '2016-03-31'
    fixed.universe.asOf = fixed.asOf
    fixed.companies[0].decisionAt = fixed.asOf
    fixed.companies[0].split = 'final-holdout'
    fixed.companies[0].entryYear = 2016
    fixed.companies[0].observations = [{ fy: 2016, periodStart: '2015-02-01', periodEnd: '2016-01-30', availableAt: '2016-03-15', ocf: 10, capex: 3, shares: 10, source: 'synthetic-10-k' }]
    fixed.companies[0].epsObservations = []
    fixed.companies[0].outcomeAudit = []
    expect(validateV4ResearchPanel(fixed).reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
  })

  it('rejects raw SEC facts filed after the decision date', () => {
    const facts = { 'us-gaap': { Revenues: { units: { USD: [
      { accn: '0001', start: '2014-01-01', end: '2014-12-31', filed: '2015-02-01', val: 1 },
      { accn: '0002', start: '2015-01-01', end: '2015-12-31', filed: '2016-02-01', val: 2 },
    ] } } } }
    const result = validateV4ResearchPitFacts({ cik: 1, facts }, { asOf })
    expect(result.valid).toBe(false)
    expect(result.reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
    expect(result.checkedFacts).toBe(2)
  })

  it('retains the DuPont delisting without misclassifying the United Technologies rename', () => {
    const frozen = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/v4-research-panel-2015.json'), 'utf8'))
    const dd = frozen.universe.securities.find((row) => row.ticker === 'DD')
    const utx = frozen.universe.securities.find((row) => row.ticker === 'UTX')
    expect(validateV4ResearchPanel(frozen).valid).toBe(true)
    expect(dd).toMatchObject({ endDate: '2017-09-01', lifecycle: { kind: 'merger-delisting' } })
    expect(frozen.companies.find((row) => row.ticker === 'DD').status).toBe('eligible')
    expect(frozen.companies.find((row) => row.ticker === 'DD').quoteSecurity.spinOffs).toContainEqual(expect.objectContaining({ effectiveAt: '2015-07-01', distributed: { CC: 0.2 }, sourceFile: 'scripts/research/v4-evidence/dd-chemours-spin-off-2015-07-01.md' }))
    expect(utx.endDate).toBeNull()
    expect(utx.lifecycle).toMatchObject({ kind: 'issuer-name-and-symbol-change', endTicker: 'RTX' })
  })

  it('keeps the preregistered selection hash separate from canonical final membership', () => {
    const selection = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/v4-final-holdout-universe-2016.json'), 'utf8'))
    const frozen = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/v4-final-holdout-panel-2016.json'), 'utf8'))
    const projection = selection.securities.map(({ industry, ticker, cik, name }) => ({ industry, ticker, cik, name }))
    const selectionHash = createHash('sha256').update(JSON.stringify(projection)).digest('hex')
    expect(frozen.universe.selectionUniverseHash).toBe(selectionHash)
    expect(frozen.universeHash).toBe(canonicalV4ResearchUniverseHash(frozen.universe.securities))
    expect(frozen.universeHash).not.toBe(selectionHash)
    expect(frozen.companies.find((row) => row.ticker === 'SJM')).toMatchObject({ entryYear: 2013, status: 'refused' })
    expect(frozen.companies.find((row) => row.ticker === 'MNST').v3Forecasts[0]).toMatchObject({ comparisonStatus: 'historical', marginOfSafety: null, marginAssessable: false })
    expect(frozen.companies.find((row) => row.ticker === 'KR').observations.every((row) => row.periodEnd > frozen.asOf)).toBe(true)
  })

  it('audits accessions across both levels of Company Facts taxonomies', () => {
    const audit = JSON.parse(readFileSync(resolve(process.cwd(), 'public/research/v4-research-data-audit.json'), 'utf8'))
    expect(audit.valid).toBe(true)
    expect(audit.panels).toHaveLength(3)
    expect(audit.panels.every((row) => row.valid && row.sourceAccessions > 0)).toBe(true)
    expect(audit.issues).toEqual([])
  })

  it('keeps the existing survivor panel out of v4 research acceptance', () => {
    const existing = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/research/pit-panel-2015-expanded.json'), 'utf8'))
    const result = validateV4ResearchPanel(existing, { asOf: existing.asOf })
    expect(result.valid).toBe(false)
    expect(result.reasons).toContain('V4_RESEARCH_PIT_UNIVERSE_MISSING')
  })
})
