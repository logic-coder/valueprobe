import { createHash } from 'node:crypto'

export const V4_RESEARCH_PROTOCOL = Object.freeze({
  version: 'v4',
  status: 'research',
  promoted: false,
  officialBaseline: 'v3',
  release: Object.freeze({
    stage: 'research',
    promoted: false,
    preview: Object.freeze({ enabled: false }),
    canary: Object.freeze({ enabled: false }),
    rollback: Object.freeze({ target: 'v3', automatic: true, drillRequired: true }),
  }),
  purpose: 'Predict cash generation before valuing it; do not optimize proximity to market price.',
  targets: Object.freeze({
    primary: 'next-fiscal-year-free-cash-flow-per-share',
    secondaryHorizonsYears: Object.freeze([3, 5]),
    valuation: 'explicit-ten-year-cash-present-value',
    terminal: 'separate-economic-constraint-and-long-horizon-diagnostic',
  }),
  candidates: Object.freeze([
    'v3',
    'zeroGrowthEarnings',
    'zeroGrowthCash',
    'symmetricBlend',
    'accrualQuality',
    'normalizedOwnerEarnings',
  ]),
  evaluationCandidate: 'symmetricBlend',
  allowedInputs: Object.freeze([
    'pit-annual-eps',
    'pit-annual-cfo',
    'pit-annual-capex',
    'pit-annual-revenue',
    'pit-annual-operating-income',
    'pit-annual-book-value',
    'pit-annual-depreciation',
    'pit-annual-sbc',
    'pit-shares-and-corporate-actions',
  ]),
  forbiddenInputs: Object.freeze([
    'future-filings',
    'future-index-membership',
    'survivor-only-universe',
    'market-price-as-intrinsic-value-target',
    'post-outcome-comparable-filter',
  ]),
  split: Object.freeze({
    scheme: 'purged-walk-forward-with-fixed-candidate',
    purgeYears: 5,
    embargoYears: 1,
    clusterBy: Object.freeze(['issuer', 'entryYear']),
    finalHoldout: Object.freeze({ sealed: true, source: 'scripts/research/v4-research-holdout-2018.json', universeHash: '6363a23c71bab7eae832a9a0030095156f9e765a8f613ace9c38beb2a23ada70', panelSha256: '4ee3edeb98a5d21ab36788b723371b08de966e9ca7398e194325fbb439e93563' }),
    existingPanelsRole: 'development-only',
  }),
  estimation: Object.freeze({
    weightPrior: 0.5,
    weightPriorStrength: 20,
    cashWeightBounds: Object.freeze([0.25, 0.75]),
    accrualPersistenceBounds: Object.freeze([0, 1]),
    accrualPersistencePrior: 0.5,
    fitMetric: 'mae',
  }),
  metrics: Object.freeze({
    primary: 'smape',
    pointGuardrails: Object.freeze(['medae', 'p90-smape', 'signed-bias', 'worst-decile']),
    interval: Object.freeze(['coverage', 'scale-normalized-winkler', 'mean-width', 'pit-calibration']),
    coverage: Object.freeze(['universe-refusal-rate', 'risk-coverage-curve', 'reason-distribution']),
    decision: Object.freeze(['separate-out-of-sample-total-return-utility']),
  }),
  gates: Object.freeze({
    data: Object.freeze({
      pointInTime: true,
      includesDelistings: true,
      completeLineage: true,
      sealedFinalHoldout: true,
    }),
    primary: Object.freeze({ economicMargin: 0.02, oneSidedConfidence: 0.95 }),
    point: Object.freeze({ maximumP90Regression: 0.05 }),
    interval: Object.freeze({ nonInferiorityMargin: 0.05, coverageTolerance: 0.15 }),
    risk: Object.freeze({
      minimumPaired: 20,
      maximumRefusalRate: 0.25,
      minimumSubgroupSize: 5,
      maximumSubgroupRegression: 0.05,
    }),
    engineering: Object.freeze({
      deterministicReplay: true,
      registeredReasonCodesOnly: true,
      zeroCriticalFindings: true,
      independentApproval: true,
      rollbackDrill: true,
    }),
  }),
  stopRules: Object.freeze([
    'stop-if-simple-zero-growth-baseline-wins',
    'stop-if-improvement-depends-on-excluding-negative-or-refused-rows',
    'stop-if-gain-disappears-without-terminal-value',
    'stop-if-confidence-interval-includes-zero',
    'stop-if-key-subgroup-significantly-regresses',
    'stop-if-lineage-or-pit-provenance-is-incomplete',
  ]),
})

export const V4_RESEARCH_REASON_CODES = Object.freeze([
  'V4_RESEARCH_PIT_UNIVERSE_MISSING',
  'V4_RESEARCH_FINAL_HOLDOUT_UNSEALED',
  'V4_RESEARCH_FACT_NOT_PIT',
  'V4_RESEARCH_INPUT_MISSING',
  'V4_RESEARCH_NON_CONSECUTIVE_HISTORY',
  'V4_RESEARCH_WEIGHT_PRIOR_ONLY',
  'V4_RESEARCH_NON_POSITIVE_VALUE',
  'V4_RESEARCH_TERMINAL_ROIC_INVALID',
  'V4_RESEARCH_INTERVAL_BOUNDS_INVALID',
  'V4_RESEARCH_SAMPLE_INSUFFICIENT',
  'V4_RESEARCH_DATA_LINEAGE_MISSING',
  'V4_RESEARCH_RISK_BUDGET_MISSING',
  'V4_RESEARCH_HOLDOUT_NOT_SCORED',
  'V4_RESEARCH_PRIMARY_MARGIN_NOT_MET',
  'V4_RESEARCH_CONFIDENCE_INCLUDES_ZERO',
  'V4_RESEARCH_INTERVAL_REGRESSION',
  'V4_RESEARCH_TAIL_REGRESSION',
  'V4_RESEARCH_REFUSAL_BUDGET_EXCEEDED',
  'V4_RESEARCH_SUBGROUP_REGRESSION',
  'V4_RESEARCH_ENGINEERING_GATE_FAILED',
])

export function v4ResearchProtocolHash () {
  return createHash('sha256').update(JSON.stringify(V4_RESEARCH_PROTOCOL)).digest('hex')
}

export function v4ResearchPromotionBlockers (protocol = V4_RESEARCH_PROTOCOL) {
  const blockers = []
  if (!protocol.gates.data.sealedFinalHoldout || !protocol.split.finalHoldout.sealed) blockers.push('V4_RESEARCH_FINAL_HOLDOUT_UNSEALED')
  if (protocol.gates.primary.economicMargin === null) blockers.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (protocol.gates.interval.nonInferiorityMargin === null || protocol.gates.interval.coverageTolerance === null) blockers.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  if (protocol.gates.risk.maximumRefusalRate === null || protocol.gates.risk.maximumSubgroupRegression === null) blockers.push('V4_RESEARCH_RISK_BUDGET_MISSING')
  return blockers
}
