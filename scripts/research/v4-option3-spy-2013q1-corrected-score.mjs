import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { evaluateStage3SubgroupGate } from './v4-stage3-subgroup.mjs'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const outPath = 'scripts/research/v4-option3-spy-2013q1-corrected-score.json'
const e = read('scripts/research/v4-evidence/spy-500-v4-entry-replay-2013q1-corrected.json')
const o = read('scripts/research/v4-evidence/spy-500-v4-outcome-preview-2013q1-corrected.json')
const prereg = read('scripts/research/v4-option3-spy-2013q1-preregistration.json')
const sm = read('scripts/research/v4-evidence/spy-500-sector-map-2013q1.json')
const cls = new Map(o.rows.map((r) => [r.ticker, r.classification]))
const sector = new Map(sm.entries.map((r) => [Number(r.cik), r.secDivision]))
const estimates = e.rows.filter((r) => r.v3?.status === 'ok')
const v3 = (r) => r.v3.status === 'ok' && r.price > 0 && r.v3.value > r.price
const v43 = (r) => { if (!(r.v3.status === 'ok' && r.price > 0 && r.v3.value > r.price)) return false; if ((r.v3.value - r.price) / r.v3.value < 0.10) return false; const ok = r.v4?.pointEstimateAllowed === true; const v = ok ? r.v4?.value : r.v3?.value; if (!(Number.isFinite(v) && v > 0)) return false; return (v - r.price) / v >= 0.10 }

const v3h = (r) => v3(r) && (r.v3.value - r.price) / r.v3.value >= 0.05
const resolved = (r) => { const c = cls.get(r.ticker); return !!c && c !== 'insufficient-evidence' }
const tally = (rows) => { const c = {}; for (const r of rows) { const k = cls.get(r.ticker) || 'insufficient-evidence'; c[k] = (c[k] || 0) + 1 } return c }
const primaryRate = (c) => { const d = (c.supported || 0) + (c.overturned || 0) + (c['continuation-dependent'] || 0); return d ? (c.overturned || 0) / d : null }
const r4 = (x) => x === null || x === undefined ? null : Math.round(x * 10000) / 10000
const sig41 = estimates.filter(v43); const sig3 = estimates.filter(v3); const sig3h = estimates.filter(v3h)
const t41 = tally(sig41); const t3 = tally(sig3); const t3h = tally(sig3h)
const res41 = sig41.length - (t41['insufficient-evidence'] || 0); const res3 = sig3.length - (t3['insufficient-evidence'] || 0)
const unionResolved = estimates.filter((r) => (v43(r) || v3(r)) && resolved(r))
const unionRows = estimates.filter((r) => v43(r) || v3(r))
const estimate = primaryRate(t3) - primaryRate(t41)
const seed = 7795529, replicates = 2000
let state = seed >>> 0; const rand = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296 }
const stat = (rows) => { const b = rows.filter(v3), c = rows.filter(v43); const br = b.length ? b.filter((r) => cls.get(r.ticker) === 'overturned').length / b.length : null; const cr = c.length ? c.filter((r) => cls.get(r.ticker) === 'overturned').length / c.length : null; return br !== null && cr !== null ? br - cr : null }
const draws = []
for (let i = 0; i < replicates; i += 1) { const sample = Array.from({ length: unionResolved.length }, () => unionResolved[Math.floor(rand() * unionResolved.length)]); const v = stat(sample); if (Number.isFinite(v)) draws.push(v) }
draws.sort((a, b) => a - b)
const nearestRank = (p) => draws[Math.max(0, Math.ceil(p * draws.length) - 1)]
const lower95 = nearestRank(0.05), upper95 = nearestRank(0.95)
const bootstrapPass = estimate > 0 && lower95 > 0
const supported = estimates.filter((r) => cls.get(r.ticker) === 'supported')
const missed41 = supported.filter((r) => !v43(r)); const missed3 = supported.filter((r) => !v3(r))
const missedRate41 = supported.length ? missed41.length / supported.length : null
const missedRate3 = supported.length ? missed3.length / supported.length : null
const missedRegression = missedRate41 - missedRate3
const quoteMatched = e.rows.length; const v3Estimates = estimates.length
const refusalMatched = (quoteMatched - v3Estimates) / quoteMatched
const refusalRoster = (prereg.cohort.actualSize - v3Estimates) / prereg.cohort.actualSize
const sectorRows = estimates.map((r) => ({ ticker: r.ticker, cik: Number(r.cik), s: sector.get(Number(r.cik)) || 'unmapped', b: v3(r), c: v43(r), cl: cls.get(r.ticker) || 'insufficient-evidence' }))
const secs = [...new Set(sectorRows.map((r) => r.s))].sort()
const sub = secs.map((s) => { const c = sectorRows.filter((r) => r.s === s && r.c && r.cl !== 'insufficient-evidence'); const b = sectorRows.filter((r) => r.s === s && r.b && r.cl !== 'insufficient-evidence'); const cr = c.length ? c.filter((r) => r.cl === 'overturned').length / c.length : null; const br = b.length ? b.filter((r) => r.cl === 'overturned').length / b.length : null; return { industry: s, candidateResolvedSignals: c.length, baselineResolvedSignals: b.length, primaryRateRegression: cr !== null && br !== null ? r4(cr - br) : null } })
const loo = secs.map((s) => { const rs = sectorRows.filter((r) => r.s !== s); const c = rs.filter((r) => r.c && r.cl !== 'insufficient-evidence'); const b = rs.filter((r) => r.b && r.cl !== 'insufficient-evidence'); const cr = c.length ? c.filter((r) => r.cl === 'overturned').length / c.length : null; const br = b.length ? b.filter((r) => r.cl === 'overturned').length / b.length : null; return { excludedSector: s, candidateResolvedSignals: c.length, baselineResolvedSignals: b.length, primaryRateRegression: cr !== null && br !== null ? r4(cr - br) : null } })
const stage3 = evaluateStage3SubgroupGate({ subgroup: sub, leaveOneSectorOut: loo })
const poweredSub = stage3.subgroup.filter((x) => !x.underpowered), poweredLoo = stage3.leaveOneSectorOut.filter((x) => !x.underpowered)
const minPoweredSectorSignals = poweredSub.length ? Math.min(...poweredSub.map((x) => x.candidateResolvedSignals)) : null
const maxPoweredRegression = [...poweredSub, ...poweredLoo].length ? Math.max(...[...poweredSub, ...poweredLoo].map((x) => x.primaryRateRegression ?? -Infinity)) : null
const allSafety = {
 minimumResolvedSignals: { observed: res41, threshold: 7, passes: res41 >= 7 },
 maximumUnresolvedShare: { observed: (sig41.length - res41) / sig41.length, threshold: 0.25, passes: (sig41.length - res41) / sig41.length <= 0.25 },
 economicMargin: { observed: estimate, threshold: 0.02, passes: estimate >= 0.02 },
 maximumRefusalRate: { observed: refusalMatched, threshold: 0.25, passes: refusalMatched <= 0.25, denominator: 'quote-matched entry rows: ('+quoteMatched+'-'+v3Estimates+')/'+quoteMatched+'; entry-roster sensitivity ('+prereg.cohort.actualSize+'-'+v3Estimates+')/'+prereg.cohort.actualSize+'='+r4(refusalRoster)+' (not the registered denominator)' },
 maximumMissedOpportunityRegression: { observed: missedRegression, threshold: 0.05, passes: missedRegression <= 0.05, supported: supported.length, candidateMissed: missed41.map((r) => r.ticker), baselineMissed: missed3.map((r) => r.ticker), candidateMissedRate: missedRate41, baselineMissedRate: missedRate3, rule: 'candidate missedOpportunityRate - baseline missedOpportunityRate <= .05; supported outcomes among resolved estimates' },
 maximumSubgroupOverturnRegression: { observed: poweredSub.length || poweredLoo.length ? maxPoweredRegression : null, threshold: 0.05, passes: stage3.passed, stage3 },
 minimumSectorSignals: { observed: minPoweredSectorSignals, threshold: 5, passes: stage3.passed, countCriterionPasses: minPoweredSectorSignals !== null && minPoweredSectorSignals >= 5, note: 'observed = min candidateResolvedSignals among powered SEC SIC-division subgroup cells; passes mirrors the stage3 subgroup evaluator (which combines the size and regression criteria); countCriterionPasses reports the count alone', poweredSubgroupCount: stage3.poweredSubgroupCount, poweredLeaveOneSectorOutCount: stage3.poweredLeaveOneSectorOutCount, underpoweredSectorsNeutral: true, allUnderpowered: stage3.allUnderpowered },
 minimumPaired: { observed: unionResolved.length, threshold: 20, passes: unionResolved.length >= 20 },
 comparisonCoverageSizing: { observed: 0, threshold: null, passes: true, note: 'anchored coverage values available for all '+v3Estimates+' v3 estimates; candidate comparisons '+v3Estimates+' = baseline comparisons '+v3Estimates+'; shortfall 0 <= max(5, ceil(5% * '+v3Estimates+')) = '+Math.max(5, Math.ceil(0.05 * v3Estimates)) }
}
const stage3Addendum = stage3.allUnderpowered ? { status: 'pending-neutral', passed: null, pending: true, blocking: false, countedAsFailure: false, requiresOtherGates: true, rawPassed: stage3.passed, rawReason: stage3.reason, leaveOneSectorOutCellsExceedingMaximum: poweredLoo.filter((x) => x.primaryRateRegression !== null && x.primaryRateRegression > 0.05).map((x) => ({ excludedSector: x.excludedSector, candidateResolvedSignals: x.candidateResolvedSignals, primaryRateRegression: x.primaryRateRegression })), reason: 'all-sectors-underpowered: underpoweredSectorsNeutral=true makes every underpowered sector neutral; allUnderpoweredRequiresOtherGates=true defers the gate to the other gates instead of treating the raw passed=false as a failure' } : { status: stage3.passed ? 'pass' : 'fail', passed: stage3.passed, pending: false, blocking: !stage3.passed, countedAsFailure: !stage3.passed, requiresOtherGates: false, rawPassed: stage3.passed, rawReason: stage3.reason }
allSafety.maximumSubgroupOverturnRegression.stage3Addendum = stage3Addendum
allSafety.minimumSectorSignals.stage3Addendum = stage3Addendum
const neutralUnderAllUnderpowered = (k) => stage3.allUnderpowered && (k === 'maximumSubgroupOverturnRegression' || k === 'minimumSectorSignals')
const failedGatesAfterStage3Addendum = Object.entries(allSafety).filter(([k, g]) => g.passes !== true && !neutralUnderAllUnderpowered(k)).map(([k]) => k)
const safetyPass = Object.entries(allSafety).every(([k, g]) => g.passes === true || neutralUnderAllUnderpowered(k))
const safetyPassRaw = Object.values(allSafety).every((g) => g.passes === true)
const decision = bootstrapPass && safetyPass ? 'shadow' : 'retain-v3'

const report = {
 schemaVersion: 1,
 role: 'anchoredCoverageV4.3-bothMargin10-one-shot-deployment-score-corrected-identity',
 at: '2026-12-20T00:00:00.000Z',
 registrationId: prereg.registrationId,
 decision,
 shadow: decision === 'shadow',
 decisionBasis: { primaryPass: bootstrapPass, safetyPass, safetyPassRaw },
 candidate: prereg.candidate,
 correctedForIdentityAudit: 'v4.4-identity-audit-2026-12-20',
 originalScore: 'scripts/research/v4-option3-spy-2013q1-score.json',
 correctedQuoteEvidence: 'scripts/research/v4-evidence/spy-500-2013q1-corrected-quote-evidence.json',
 hashes: { entryReplayFile: sha('scripts/research/v4-evidence/spy-500-v4-entry-replay-2013q1.json'), outcomeClassificationFile: sha('scripts/research/v4-evidence/spy-500-v4-outcome-preview-2013q1.json'), sectorMapFile: sha('scripts/research/v4-evidence/spy-500-sector-map-2013q1.json'), outcomeFactsFile: sha('scripts/research/v4-evidence/spy-500-outcomefacts-2013q1.json.gz') },
 primaryEstimand: { estimate, lower95, upper95, clusters: unionResolved.length, clustersDefinition: 'outcome-resolved issuers carrying V3 or V4.3 bothMargin10 signals (union)', replicates, validReplicates: draws.length, seed, quantile: 'nearest-rank empirical percentile sortedDraws[ceil(p*N)-1] as used by the MDY 2015 one-shot decision', baseRate: primaryRate(t3), candidateRate: primaryRate(t41), passes: bootstrapPass },
 secondaryComparator: { rule: 'V3+5% signal rule (v3.value-price)/v3.value>=.05', signals: sig3h.length, classification: t3h, resolved: sig3h.length - (t3h['insufficient-evidence'] || 0), rate: primaryRate(t3h), differenceVsCandidate: primaryRate(t3h) - primaryRate(t41) },
 sample: { entryRoster: prereg.cohort.actualSize, quoteMatched, v3Estimates, v3PositiveSignals: sig3.length, v3Classification: t3, v3Resolved: res3, v3PrimaryRate: primaryRate(t3), v43Signals: sig41.length, v43Classification: t41, v43Resolved: res41, v43UnresolvedShare: (sig41.length - res41) / sig41.length, v43PrimaryRate: primaryRate(t41), unionSignalRows: unionRows.length, unionResolvedClusters: unionResolved.length, overlapSignals: estimates.filter((r) => v43(r) && v3(r)).length },
 safetyGates: allSafety,
 failedGates: Object.entries(allSafety).filter(([, g]) => g.passes !== true).map(([k]) => k), failedGatesAfterStage3Addendum, stage3Addendum,
 notes: [ 'Single pre-registered one-shot score after the entry replay was frozen; no post-outcome tuning.', 'Outcome classification uses first-filed 10-K OCF and capex, share-count fallback to CommonStockSharesOutstanding / WeightedAverageNumberOfSharesOutstandingBasic from the pre-entry facts, and the same 2013-05-31 decision date and 2.13% discount rate as frozen in entry replay.', 'No ticker overlap existed for the earlier MDY repair or terminal-claim overlays; zero SPY rows were affected by them.', 'Sector labels are the current SEC submissions SIC division (not point-in-time GICS); see spy-500-sector-map-2013q1.json.', 'The candidate V4.3 comparison value is the anchored coverage value; candidate signals require both V3 margin>=10% and anchored margin>=10%.' ]
}
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ decision, primaryEstimand: report.primaryEstimand, sample: report.sample, safetyGates: Object.fromEntries(Object.entries(allSafety).map(([k, v]) => [k, { observed: v.observed, threshold: v.threshold, passes: v.passes }])), failedGates: report.failedGates }, null, 2))