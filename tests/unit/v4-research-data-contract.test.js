import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { canonicalV4ResearchPanelHash, canonicalV4ResearchUniverseHash, validateV4ResearchPanel, validateV4ResearchPitFacts, validateV4ResearchUniverse } from '../../scripts/research/v4-research-data-contract.mjs'

const asOf = '2015-10-30'
const securities = [
  { cik: 1, ticker: 'LIVE', exchange: 'NYSE', startDate: '2010-01-01', endDate: null, selectionReason: 'active-member', membershipEvidence: { source: 'synthetic', observedAt: '2010-01-01' } },
  { cik: 2, ticker: 'DEAD', exchange: 'NYSE', startDate: '2010-01-01', endDate: '2017-01-01', selectionReason: 'delisted-after-entry', membershipEvidence: { source: 'synthetic', observedAt: '2010-01-01' } },
]
const universeHash = canonicalV4ResearchUniverseHash(securities)
const universe = {
  asOf, universeHash, universeFrozenAt: `${asOf}T23:59:59Z`, selectionSource: 'synthetic-historical-index',
  includesDelistings: true,
  delistingCoverage: { reviewed: true, source: 'synthetic-delisting-feed' },
  pointInTimeMembershipEvidence: { source: 'synthetic-index-snapshot', snapshotAt: asOf, hash: 'a'.repeat(64) },
  securities,
}
const fact = (fy, availableAt) => ({ fy, val: 2, periodEnd: `${fy}-12-31`, availableAt, source: 'synthetic-10-k' })
const company = (cik, ticker) => ({
  cik, ticker, industry: 'Technology', entryDate: asOf, entryYear: 2015, status: 'eligible',
  factsSha256: 'b'.repeat(64),
  lineage: { sourceFactsSha256: 'b'.repeat(64), transformations: ['synthetic-fixture'] },
  epsSeries: Array.from({ length: 10 }, (_, index) => fact(2005 + index, `${2006 + index}-02-01`)),
  baseYears: [2013, 2014].map((fy) => ({ ...fact(fy, `${fy + 1}-02-01`), ocf: 10, capex: 3 })),
  revenueChecks: [2013, 2014].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  observations: [2016].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  epsObservations: [2016].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  outcomeAudit: [2016].map((fy) => fact(fy, `${fy + 1}-02-01`)),
})
const panel = { asOf, universeHash, universe, companies: [company(1, 'LIVE'), company(2, 'DEAD')] }

describe('v4 research point-in-time data contract', () => {
  it('accepts a frozen universe with post-entry delistings and complete lineage', () => {
    expect(validateV4ResearchUniverse(universe).valid).toBe(true)
    expect(validateV4ResearchPanel(panel).valid).toBe(true)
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

  it('rejects future inputs but allows post-entry outcome availability', () => {
    const leaked = structuredClone(panel)
    leaked.companies[0].baseYears[0].availableAt = '2016-02-01'
    expect(validateV4ResearchPanel(leaked).reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
    expect(validateV4ResearchPanel(panel).valid).toBe(true)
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
    training.companies[0].observations.find((row) => row.fy === 2016).availableAt = '2015-06-01'
    expect(validateV4ResearchPanel(training).reasons).toContain('V4_RESEARCH_FACT_NOT_PIT')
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
    expect(utx.endDate).toBeNull()
    expect(utx.lifecycle).toMatchObject({ kind: 'issuer-name-and-symbol-change', endTicker: 'RTX' })
  })

  it('audits accessions across both levels of Company Facts taxonomies', () => {
    const audit = JSON.parse(readFileSync(resolve(process.cwd(), 'public/research/v4-research-data-audit.json'), 'utf8'))
    expect(audit.valid).toBe(true)
    expect(audit.panels).toHaveLength(2)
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
