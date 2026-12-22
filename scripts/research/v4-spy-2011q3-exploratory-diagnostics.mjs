// Post hoc, exploratory only. Reads the frozen 2011 SPY2011 entry/outcome/score and never changes them.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const e = read('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json')
const o = read('scripts/research/v4-evidence/spy-500-v4-outcome-preview-2011q3.json')
const score = read('scripts/research/v4-option3-spy-2011q3-score.json')
const cls = new Map(o.rows.map((r) => [r.ticker, r.classification]))
const estimates = e.rows.filter((r) => r.v3?.status === 'ok')
const isBase = (r) => r.v3?.status === 'ok' && r.v3.value > r.price
const margin = (v, p) => (Number.isFinite(v) && v > 0 ? (v - p) / v : null)
const round = (x) => x === null || x === undefined ? null : Math.round(x * 10000) / 10000
const tally = (rows) => { const c = {}; for (const r of rows) c[cls.get(r.ticker)] = (c[cls.get(r.ticker)] || 0) + 1; return c }
const rate = (t) => { const d = (t.overturned || 0) + (t.supported || 0) + (t['continuation-dependent'] || 0); return d ? (t.overturned || 0) / d : null }
const base = estimates.filter(isBase), cand = estimates.filter((r) => r.v44Signal === true), removed = base.filter((r) => !r.v44Signal)
const all = tally(estimates), baseTally = tally(base), candTally = tally(cand), removedTally = tally(removed)
const out = (r) => ({ ticker: r.ticker, cik: r.cik, outcome: cls.get(r.ticker) ?? 'insufficient-evidence', price: r.price, v3Value: r.v3?.value ?? null, v4Value: r.v4?.value ?? null, v3Margin: round(margin(r.v3?.value, r.price)), v4Margin: round(margin(r.v4?.value, r.price)), v3Positive: isBase(r), v4Signal: r.v44Signal === true, v4PointEstimateAllowed: r.v4?.pointEstimateAllowed === true, comparability: r.v4?.comparability ?? null, comparisonStatus: r.v4?.comparisonStatus ?? null, eligibilityReasons: r.eligibility?.reasons ?? [] })
const supportedRows = estimates.filter((r) => cls.get(r.ticker) === 'supported')
const missed = supportedRows.filter((r) => !r.v44Signal)
function missGroup (r) {
  if (r.v44Signal) return 'captured-by-v4.4'
  if (!isBase(r)) return 'v3-below-price (also baseline-missed)'
  if (r.v4?.pointEstimateAllowed !== true || r.v4?.comparability !== 'comparable' || r.v4?.comparisonStatus) return 'v4-point/quote-comparability exclusion'
  if (margin(r.v3.value, r.price) < 0.10 && margin(r.v4.value, r.price) < 0.10) return 'both-margins-below-10%'
  if (margin(r.v3.value, r.price) < 0.10) return 'v3-margin-below-10% only'
  if (margin(r.v4.value, r.price) < 0.10) return 'v4-margin-below-10% only'
  return 'other'
}
function exclusionGroup (r) {
  if (r.v4?.comparisonStatus) return 'v4-comparison-status-historical'
  if (r.v4?.pointEstimateAllowed !== true || r.v4?.comparability !== 'comparable') return 'v4-point-or-comparability'
  const a = margin(r.v3.value, r.price), b = margin(r.v4.value, r.price)
  if (a < 0.10 && b < 0.10) return 'both-margins-below-10%'
  if (a < 0.10) return 'v3-margin-below-10% only'
  if (b < 0.10) return 'v4-margin-below-10% only'
  return 'other'
}
const countBy = (rows, fn) => { const c = {}; for (const r of rows) { const k = fn(r); c[k] = (c[k] || 0) + 1 } return c }
const warningCandidates = estimates.filter((r) => margin(r.v4.value, r.price) > 0.10 && r.v4.value / r.price > 10)
const anomalyRows = warningCandidates.map((r) => ({ ...out(r), v4ValueOverPrice: +(r.v4.value / r.price).toFixed(2), v4Warnings: r.v4?.warnings ?? [] }))
const stage3 = score.safetyGates.maximumSubgroupOverturnRegression.stage3
const poweredSub = stage3.subgroup.filter((x) => !x.underpowered)
const maxLoo = [...stage3.leaveOneSectorOut].filter((x) => !x.underpowered).sort((a, b) => b.primaryRateRegression - a.primaryRateRegression)[0]
const near = cand.map((r) => ({ ticker: r.ticker, minMargin: Math.min(margin(r.v3.value, r.price), margin(r.v4.value, r.price)) })).filter((x) => x.minMargin < 0.15).sort((a, b) => a.minMargin - b.minMargin)
const unresolvedCand = o.rows.filter((r) => r.classification === 'insufficient-evidence' && cand.some((x) => x.ticker === r.ticker))
const report = {
  schemaVersion: 1, role: 'v4.4-spy2011-exploratory-posthoc-diagnostics', at: '2026-12-22', status: 'exploratory-posthoc-not-confirmatory-no-threshold-change',
  sourceFiles: Object.fromEntries(['scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json', 'scripts/research/v4-evidence/spy-500-v4-outcome-preview-2011q3.json', 'scripts/research/v4-option3-spy-2011q3-score.json', 'scripts/research/v4-option3-spy-2011q3-preregistration.json'].map((p) => [p, sha(p)])),
  frozenPrimary: { estimate: score.primaryEstimand.estimate, lower95: score.primaryEstimand.lower95, upper95: score.primaryEstimand.upper95, baseRate: score.primaryEstimand.baseRate, candidateRate: score.primaryEstimand.candidateRate, clusters: score.primaryEstimand.clusters, validReplicates: score.primaryEstimand.validReplicates, decision: score.decision, failedGates: score.failedGates },
  allEstimates: { n: estimates.length, classification: all },
  baselineVsCandidate: {
    baselineV3Positive: { n: base.length, classification: baseTally, resolved: base.length - (baseTally['insufficient-evidence'] || 0), overturnRate: rate(baseTally) },
    v44Candidates: { n: cand.length, classification: candTally, resolved: cand.length - (candTally['insufficient-evidence'] || 0), overturnRate: rate(candTally) },
    baselinePositiveRemovedByV44: { n: removed.length, classification: removedTally, resolved: removed.length - (removedTally['insufficient-evidence'] || 0), overturnRate: rate(removedTally) },
    nonBaselineEstimates: { n: estimates.length - base.length, classification: tally(estimates.filter((r) => !isBase(r))) },
    removedShareOfBaseline: removed.length / base.length,
    addedByV44: cand.filter((r) => !isBase(r)).length
  },
  missedOpportunity: {
    definition: 'supported among all 192 v3 estimates; missed = not signaled by the arm (same denominator as frozen gate)',
    supportedAll: supportedRows.length, captured: supportedRows.length - missed.length, missed: missed.length, baselineMissed: supportedRows.filter((r) => !isBase(r)).length,
    candidateMissedRate: missed.length / supportedRows.length, baselineMissedRate: supportedRows.filter((r) => !isBase(r)).length / supportedRows.length,
    regression: score.safetyGates.maximumMissedOpportunityRegression.observed,
    missedGroups: countBy(missed, missGroup), missedRows: missed.map((r) => ({ ...out(r), missGroup: missGroup(r) })),
    baselineHitSupports: supportedRows.filter(isBase).length, ofBaselineHitSupportsMissed: supportedRows.filter((r) => isBase(r) && !r.v44Signal).length
  },
  v3PositiveExclusions: { n: removed.length, groups: countBy(removed, exclusionGroup), rows: removed.map((r) => ({ ...out(r), exclusionGroup: exclusionGroup(r) })) },
  borderline: { candidateNearestThreshold: near, candidateNearestCountBelow15pp: near.length, maximumSubgroupRegression: score.safetyGates.maximumSubgroupOverturnRegression.observed, subgroupHeadroom: +(0.05 - score.safetyGates.maximumSubgroupOverturnRegression.observed).toFixed(4), poweredSubgroupSectors: poweredSub.map((x) => x.industry), poweredLeaveOneOutCount: stage3.poweredLeaveOneOutCount, worstLeaveOneOut: maxLoo ?? null },
  unresolvedCandidates: unresolvedCand,
  unresolvedAllReasons: o.unresolvedReasons,
  qualityFlags: { rule: 'arbitrary exploratory flag: v4.value/price >10 among estimates with v4 margin >10%', count: anomalyRows.length, rows: anomalyRows },
  notes: ['Purely post hoc and exploratory. The frozen pre-registration, entry replay, outcome classification, score and thresholds were not edited.', 'No result here changes the decision retain-v3 or the paused production state.', 'Rows were classified by the existing outcome classification map; all counts are from the frozen score inputs.', 'The 12 missed supported names include 6 that the V3 baseline also missed; the other 6 are incremental misses created by V4.4 filtering.', 'The quality flags are diagnostic only: LUV is one of the 12 missed supported names; HOG is continuation-dependent and not a supported outcome.', 'All arithmetic is deterministic count decomposition, not a new significance test or gate.']
}
fs.writeFileSync('scripts/research/v4-option3-spy-2011q3-exploratory-diagnostics-2026-12-22.json', JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ candidate: report.baselineVsCandidate.v44Candidates, removed: report.baselineVsCandidate.baselinePositiveRemovedByV44, missedGroups: report.missedOpportunity.missedGroups, exclusions: report.v3PositiveExclusions.groups, borderline: report.borderline, qualityFlags: report.qualityFlags.rows.map((r) => r.ticker) }, null, 2))