import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { canonicalV4ResearchPanelHash, canonicalV4ResearchUniverseHash } from '../../scripts/research/v4-research-data-contract.mjs'
import { v4ResearchProtocolHash } from '../../scripts/research/v4-research-protocol.mjs'
import {
  buildV4ResearchTrainingRows, buildV4ResearchValidation, clusterBootstrapMeanLowerBound,
  evaluateV4ResearchPromotion, fitPredictions, validateV4ResearchArtifact, validateV4ResearchRiskBudget, walkForward,
} from '../../scripts/research/v4-research-validation-lib.mjs'

const asOf = '2015-10-30'
const securities = [{ cik: 1, ticker: 'TEST', exchange: 'NYSE', startDate: '2010-01-01', endDate: null, selectionReason: 'active', membershipEvidence: { source: 'synthetic', observedAt: '2010-01-01' } }]
const universeHash = canonicalV4ResearchUniverseHash(securities)
const universe = {
  asOf, universeHash, universeFrozenAt: `${asOf}T23:59:59Z`, selectionSource: 'synthetic',
  includesDelistings: true, delistingCoverage: { reviewed: true, source: 'synthetic' },
  pointInTimeMembershipEvidence: { source: 'synthetic', snapshotAt: asOf, hash: 'a'.repeat(64) }, securities,
}
const fact = (fy, availableAt) => ({ fy, val: 2, periodEnd: `${fy}-12-31`, availableAt, source: 'synthetic' })
const base = (fy) => ({
  ...fact(fy, `${fy + 1}-02-01`), ocf: 100 + (fy - 2011) * 20, capex: 20, shares: 10,
  depreciation: 10, sbc: 1, operatingIncome: 50, income: 20, openingEquity: 100,
})
const observation = (fy) => ({ fy, ocf: 100 + (fy - 2011) * 20, capex: 20, shares: 10, availableAt: `${fy + 1}-02-01`, source: 'synthetic' })
const company = {
  cik: 1, ticker: 'TEST', industry: 'Technology', entryDate: asOf, entryYear: 2015, status: 'eligible',
  factsSha256: 'b'.repeat(64), lineage: { sourceFactsSha256: 'b'.repeat(64), transformations: ['synthetic'] },
  epsSeries: [2011, 2012, 2013, 2014].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  baseYears: [2011, 2012, 2013, 2014].map(base),
  revenueChecks: [2011, 2012, 2013, 2014].map((fy) => ({ ...fact(fy, `${fy + 1}-02-01`), revenue: 1000, shares: 10 })),
  observations: [2012, 2013, 2014, 2015].map(observation),
  epsObservations: [2012, 2013, 2014, 2015].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  outcomeAudit: [2012, 2013, 2014, 2015].map((fy) => fact(fy, `${fy + 1}-02-01`)),
  v3Forecasts: [{ fy: 2013, value: 3 }, { fy: 2014, value: 4 }],
}
const panel = { asOf, universeHash, universe, companies: [company] }

const riskBudget = {
  minimumPaired: 20, economicMargin: 0.02, maximumP90Regression: 0.05,
  intervalNonInferiorityMargin: 0.05, coverageTolerance: 0.15, maximumRefusalRate: 0.25,
  minimumSubgroupSize: 5, maximumSubgroupRegression: 0.05,
  engineering: { deterministicReplay: true, registeredReasonCodesOnly: true, zeroCriticalFindings: true, independentApproval: true, rollbackDrill: true },
  protocolHash: v4ResearchProtocolHash(),
  finalHoldout: { sealed: true, source: 'synthetic-holdout', universeHash: 'c'.repeat(64), panelSha256: 'd'.repeat(64) },
}

describe('v4 research panel adapter and walk-forward validation', () => {
  it('builds per-share next-year cash targets from point-in-time annual rows', () => {
    const result = buildV4ResearchTrainingRows(panel)
    expect(result.skipped).toEqual([])
    expect(result.rows).toHaveLength(2)
    expect(result.rows[0]).toMatchObject({ earnings: 2, cash: 10, actual: 14, targetFy: 2014, v3: 3 })
    expect(result.rows[1]).toMatchObject({ earnings: 2, cash: 12, actual: 16, targetFy: 2015, v3: 4 })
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
    const predictions = [{ issuer: '1', industry: 'Technology', decisionYear: 2015, actual: 1, predictions: { v3: 2, symmetricBlend: 1 }, intervals: { v3: { low: 0, high: 3 }, symmetricBlend: { low: 0, high: 2 } } }]
    const result = evaluateV4ResearchPromotion({ predictions, dataContract: { valid: true, reasons: [] }, riskBudget, holdoutSealed: false, holdoutScored: false, universeCount: 1, refusedCount: 0 })
    expect(result.promoted).toBe(false)
    expect(result.blockers).toContain('V4_RESEARCH_HOLDOUT_NOT_SCORED')
    expect(result.blockers).toContain('V4_RESEARCH_SAMPLE_INSUFFICIENT')
  })

  it('allows independent review only when every predeclared gate passes', () => {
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
    const result = evaluateV4ResearchPromotion({ predictions, dataContract: { valid: true, reasons: [] }, riskBudget, holdoutSealed: true, holdoutScored: true, universeCount: 40, refusedCount: 0 })
    expect(result.promoted).toBe(false)
    expect(result.blockers).toEqual([])
    expect(result.eligibleForIndependentReview).toBe(true)
    expect(result.checks.primaryImprovement).toBeGreaterThan(0)
    expect(result.checks.bootstrap.lower95).toBeGreaterThan(0)
    expect(clusterBootstrapMeanLowerBound([1, 2, 3], ['a', 'a', 'b']).lower95).not.toBeNull()
  })

  it('rejects missing interval bounds instead of awarding full coverage', () => {
    const predictions = Array.from({ length: 30 }, (_, index) => ({
      issuer: String(index), industry: 'Technology', decisionYear: 2015, actual: index % 5 - 2,
      predictions: { v3: index % 5, symmetricBlend: index % 5 - 2 },
      intervals: { v3: { low: -10, high: 10 }, symmetricBlend: { low: null, high: null } },
    }))
    const result = evaluateV4ResearchPromotion({ predictions, dataContract: { valid: true, reasons: [] }, riskBudget, holdoutSealed: true, holdoutScored: true, universeCount: 30, refusedCount: 0 })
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

  it('requires an independent hash-sealed holdout instead of trusting embedded holdout labels', () => {
    const holdout = structuredClone(panel)
    holdout.asOf = '2016-10-30'
    holdout.universe.asOf = holdout.asOf
    holdout.universe.universeFrozenAt = `${holdout.asOf}T23:59:59Z`
    holdout.universe.pointInTimeMembershipEvidence.snapshotAt = holdout.asOf
    holdout.universe.securities.push({ cik: 2, ticker: 'HOLDOUT', exchange: 'NYSE', startDate: '2010-01-01', endDate: null, selectionReason: 'holdout', membershipEvidence: { source: 'synthetic', observedAt: '2010-01-01' } })
    holdout.universe.universeHash = canonicalV4ResearchUniverseHash(holdout.universe.securities)
    holdout.universeHash = holdout.universe.universeHash
    holdout.companies[0].entryDate = holdout.asOf
    holdout.companies[0].entryYear = 2016
    holdout.source = 'synthetic-independent-holdout'
    const sealedBudget = {
      ...riskBudget,
      finalHoldout: {
        sealed: true,
        source: 'synthetic-independent-holdout',
        universeHash: holdout.universeHash,
        panelSha256: canonicalV4ResearchPanelHash(holdout),
      },
    }
    const sealed = buildV4ResearchValidation(panel, { riskBudget: sealedBudget, holdoutPanel: holdout })
    expect(sealed.finalHoldout.sealed).toBe(true)
    expect(sealed.finalHoldout.rows).toBe(2)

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
