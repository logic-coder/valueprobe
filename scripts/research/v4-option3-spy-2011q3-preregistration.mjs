import fs from 'node:fs'
import { createHash } from 'node:crypto'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const e = read('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json')
const quotes = read('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence-corrected.json')
const facts = read('scripts/research/v4-evidence/spy-500-2011q3-identity-corrections.json')
const tickers = e.rows.filter((r) => r.v44Signal).map((r) => r.ticker).sort()
if (tickers.length !== e.counts.v4ComparableBothMarginSignals || tickers.length !== 26) throw Error('candidate count changed')
if (new Set(e.rows.map((r) => r.ticker)).size !== e.rows.length || new Set(e.rows.map((r) => r.cik)).size !== e.rows.length) throw Error('quote rows not unique by ticker/cik')
if (e.counts.quoteMatchedRows !== 233 || e.counts.v3Estimates !== 192 || e.counts.v4PointEstimates !== 128) throw Error('entry funnel changed')
const prev = 'scripts/research/v4-option3-v44-forward-shadow-protocol-2026-12-21.json'
const prereg = {
  schemaVersion: 1,
  role: 'anchoredCoverageV4.4-untouched-cohort-one-shot-preregistration',
  registrationId: 'spy-2011-09-30-v4.4-2011-11-29-v1',
  status: 'pre-registered-before-outcome-read',
  registeredAt: new Date().toISOString(),
  candidate: { id: 'anchoredCoverageV4.4-comparableBothMargin10', version: 'v4.4-comparable-both-margin-10', ruleModule: 'src/lib/comparisonEligibility.js', ruleModuleSha256: sha('src/lib/comparisonEligibility.js'), thresholds: { v3Margin: 0.1, v4Margin: 0.1 }, rule: 'signal only when both frozen v3 and v4 arms are quote-comparable on the same security, currency, price and quote date, v4.pointEstimateAllowed===true and v4.inputs.comparability===comparable, and both margins clear the unchanged 10% threshold using the module integer-decimal test; no v3 fallback for the v4 arm.' },
  parentProtocol: { file: prev, sha256: sha(prev), note: 'same candidate, primary estimand, seed/replicates and nine safety gates as the prospective V4.4 forward-shadow protocol; this is a historical untouched-cohort one-shot with its own frozen inputs.' },
  cohort: {
    name: 'SPY S&P 500 annual-report roster 2011-09-30',
    primaryAccession: '0000950123-11-100681',
    primaryForm: 'N-30D/A',
    originalAccession: '0000950123-11-100622',
    originalForm: 'N-30D',
    filingDate: '2011-11-28',
    acceptedAtOriginal: '2011-11-28T17:48:04.000Z',
    acceptedAtPrimary: '2011-11-28T20:39:31.000Z',
    periodOfReport: '2011-09-30',
    decisionDate: '2011-11-29',
    decisionDateRule: 'first US trading session after both 2011-11-28 acceptances (both before the next session); both filings contain the identical 500-stock schedule',
    actualSize: 500, totalCommonStockUSD: 80792014610,
    selectionRule: 'Every common-stock line in the annual report Schedule of Investments. No outcome-based screening. Missing quotes or identities stay in the entry roster and are not imputed.',
    priorUse: 'Local search found no prior use of the SPY 2011-09-30 annual roster before 2026-12-21. Not in the nine V4.3 samples, the 2013 MidCap retry, the DIA panels or MidCap 2016 screen. Local search only; not proof of global non-use.',
    untouchedCohort: true,
    amendment: 'N-30D/A accession 0000950123-11-100681 accepted later the same day; audit shows only the header form/document names and one tax note amount changed (USD 15,653,865,934 -> 935); the 500-stock schedule and its total are identical.'
  },
  entryEvidence: {
    holdingsFile: { file: 'scripts/research/v4-evidence/spy-2011-09-30-holdings.json', sha256: sha('scripts/research/v4-evidence/spy-2011-09-30-holdings.json'), count: 500, totalCommonStockUSD: 80792014610 },
    amendmentAuditFile: { file: 'scripts/research/v4-evidence/spy-2011-09-30-amendment-audit-2026-12-22.json', sha256: sha('scripts/research/v4-evidence/spy-2011-09-30-amendment-audit-2026-12-22.json') },
    originalQuoteEvidenceFile: { file: 'scripts/research/v4-evidence/spy-500-2011q3-quote-evidence.json', sha256: sha('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence.json'), matchedQuotes: 233 },
    identityCorrectionsFile: { file: 'scripts/research/v4-evidence/spy-500-2011q3-identity-corrections.json', sha256: sha('scripts/research/v4-evidence/spy-500-2011q3-identity-corrections.json'), beforeVerifiedCommon: 227, afterVerifiedCommon: 233, corrected: 6 },
    quoteEvidenceFile: { file: 'scripts/research/v4-evidence/spy-500-2011q3-quote-evidence-corrected.json', sha256: sha('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence-corrected.json'), matchedQuotes: 233 },
    identityLeadsFile: { file: 'scripts/research/v4-evidence/spy-500-2011q3-identity-leads-corrected.json', sha256: sha('scripts/research/v4-evidence/spy-500-2011q3-identity-leads-corrected.json'), matched: 239, unmatched: 261 },
    factsAsOfFile: { file: 'scripts/research/v4-evidence/spy-500-companyfacts-asof-2011q3.json.gz', sha256: sha('scripts/research/v4-evidence/spy-500-companyfacts-asof-2011q3.json.gz'), issuers: 233, errors: 0, cutoff: 'filed < 2011-11-29' },
    entryReplayFile: { file: 'scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json', sha256: sha('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json') },
  },
  preOutcomeCounts: { quoteMatchedEntryRows: 233, holdingLines: 500, identityLeadsMatched: 239, identityUnresolved: 261, quoteNotFound: 6, v3Estimates: 192, v4Outputs: 192, v4PointEstimates: 128, v4ComparableBothMarginSignals: 26, v3PositiveSignalsWithPrice: 60, unionSignalRows: 60, eligibilityExclusionReasons: e.counts.eligibilityExclusionReasons },
  candidateSignalCount: 26,
  candidateSignalTickers: tickers,
  primaryEstimand: {
    definition: 'baselinePrimaryRate(V3) - candidatePrimaryRate(V4.4) among signal-bearing outcome-resolved issuers (union of V3-positive and V4.4 candidate signals).',
    baselineSignal: 'v3.status===ok and v3.value > price (strict V3-positive baseline).',
    candidateSignal: 'entry replay v44Signal/evaluateSignalEligibility===true: both arms quote-comparable, same price/date/currency, v4 pointEstimateAllowed true and both V4.4 margins >=0.10; v4.value is used, no v3 fallback.',
    rateDefinition: 'overturned / (supported + overturned + continuation-dependent) among outcome-resolved signals.',
    estimator: 'issuer-cluster bootstrap one-sided 95% lower bound, seed 7795529, 2000 replicates',
    bootstrap: { seed: 7795529, replicates: 2000, confidence: 0.95, sided: 'one-sided lower', quantile: 'nearest-rank empirical percentile sortedDraws[ceil(0.05*validReplicates)-1]', validReplicatesRule: 'require at least 1800 valid draws (90%) before reading the interval' },
    clusterRule: 'CIK is the bootstrap cluster; all 233 corrected quote rows have unique tickers and unique CIKs, so each signal row is its own issuer cluster here. No linked multi-class row in this cohort.',
    decision: 'pass iff point estimate > 0 and lower95 > 0 (strict)'
  },
  outcomeDefinition: {
    evaluator: 'scripts/research/v4-ten-year-safety-margin.mjs::buildTenYearOutcome and classifyTenYearCash',
    entryAt: '2011-11-29', decisionAt: '2011-11-29',
    horizon: 'requireFullDecade=true; ten consecutive post-entry fiscal years after 2011-11-29; for these calendar-year issuers the first eligible annual period is FY2012 and the tenth is FY2021 (already filed by registration).',
    discountRate: 'Use each frozen entry v4.inputs.discountRate (all 26 candidates have 10; all 217 v4 outputs with a stored discount have 10).',
    cashData: 'first-filed annual operating cash flow and capex per share basis, same tags and stage as the prior ten-year safety-margin outcome read; use the pre-entry share count (latest EntityCommonStockSharesOutstanding / CommonStockSharesOutstanding / WeightedAverageNumberOfSharesOutstandingBasic fallback); unresolved evidence stays unresolved, never imputed.',
    missingOutcome: 'Keep every candidate in the denominator evidence; unresolved classification affects maximumUnresolvedShare; no replacement or after-the-fact filtering.',
    continuationClassification: 'classifyTenYearCash: supported if price <= explicit PV; overturned if price > explicit PV + continuation PV at last cash / discount rate; otherwise continuation-dependent.'
  },
  safetyGates: {
    minimumResolvedSignals: { threshold: 7, definition: 'outcome-resolved candidate signals >= 7' },
    maximumUnresolvedShare: { threshold: 0.25, definition: 'unresolved candidate signals / all candidate signals <= 0.25' },
    economicMargin: { threshold: 0.02, definition: 'primary estimate >= 0.02' },
    maximumRefusalRate: { threshold: 0.25, definition: '(quote-matched entry rows - v3 estimates) / quote-matched entry rows <= 0.25; observed pre-outcome 41/233=0.1760, passes' },
    maximumMissedOpportunityRegression: { threshold: 0.05, definition: 'candidate missedOpportunityRate - baseline missedOpportunityRate <= 0.05; supported outcomes among resolved estimates; missedRate=(supported resolved estimates not signaled)/all supported resolved estimates' },
    maximumSubgroupOverturnRegression: { threshold: 0.05, definition: 'same Stage-3 powered-cell procedure as 2013Q1 gate: evaluateStage3SubgroupGate with subgroup and leave-one-sector-out cells, minimum subgroup size 5, powered cells must be within +0.05 regression' },
    minimumSectorSignals: { threshold: 5, definition: 'at least one powered subgroup and minimum candidate-resolved signals in powered subgroups >= 5' },
    minimumPaired: { threshold: 20, definition: 'outcome-resolved union signal clusters >= 20' },
    comparisonCoverageSizing: { threshold: null, definition: 'all 26 candidate rows already pass V4.4 quote/point comparability by construction; no unknown v3 fallback value is used in candidate definition' }
  },
  decisionRule: 'At the single pre-registered read: if primaryEstimand passes and all nine safety gates pass, record shadow/confirmation-passed; otherwise record retain-v3/confirmation-failed. One shot; no threshold, cohort, denominator or outcome supplementation after reading.',
  outcomeReadBeforeRegistration: false,
  preOutcomeInvariantsChecked: true,
  plannedOutcomeArtifacts: { outcomeFacts: 'scripts/research/v4-evidence/spy-500-outcomefacts-2011q3.json.gz', outcomeClassification: 'scripts/research/v4-evidence/spy-500-v4-outcome-preview-2011q3.json', sectorMap: 'scripts/research/v4-evidence/spy-500-sector-map-2011q3.json', score: 'scripts/research/v4-option3-spy-2011q3-score.json' },
  notes: ['This registration was written after the pre-outcome entry replay and before any outcome facts/classification for this cohort were fetched or read.', 'The nine V4.3 synthesis samples, 2013 MidCap supplemental, DIA panels and MidCap 2016 screen are not used as this test sample.', 'The V4.4 10% thresholds and score gates are unchanged. The entry replay attaches ratesAsOf from the frozen DGS10 observation because v3Forecast passes rate as a scalar; no value is changed.', 'Six settlement-identity flags are corrected from the same-day archived ordinary rows. Two required correcting the historical CIK 1701605->808362 (Baker Hughes) and 1730168->1054374 (Broadcom). No candidate window outcome was read.']
}
const outPath = 'scripts/research/v4-option3-spy-2011q3-preregistration.json'
fs.writeFileSync(outPath, JSON.stringify(prereg, null, 2) + '\n')
console.log(JSON.stringify({ registrationId: prereg.registrationId, registeredAt: prereg.registeredAt, candidates: tickers, selfSha: sha(outPath), entrySha: sha('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json') }, null, 2))
