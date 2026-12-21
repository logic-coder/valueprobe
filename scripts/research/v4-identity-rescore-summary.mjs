// Provisional corrected re-score of the 2013Q1 cohort: five wrong settlement
// securities replaced by the correct ordinary security and the verified
// same-date unadjusted WIKI close. Keeps the original score/decision untouched.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const SUMMARY_OUT = 'scripts/research/v4-option3-spy-2013q1-corrected-rescore-summary.json'
const FILES = {
  audit: 'scripts/research/v4-evidence/spy-500-2013q1-identity-audit-2026-12-20.json',
  wiki: 'scripts/research/v4-evidence/spy-500-2013q1-wiki-close-evidence.json',
  correctedQuotes: 'scripts/research/v4-evidence/spy-500-2013q1-corrected-quote-evidence.json',
  correctedEntry: 'scripts/research/v4-evidence/spy-500-v4-entry-replay-2013q1-corrected.json',
  correctedOutcome: 'scripts/research/v4-evidence/spy-500-v4-outcome-preview-2013q1-corrected.json',
  correctedScore: 'scripts/research/v4-option3-spy-2013q1-corrected-score.json',
  originalScore: 'scripts/research/v4-option3-spy-2013q1-score.json',
  originalEntry: 'scripts/research/v4-evidence/spy-500-v4-entry-replay-2013q1.json',
  originalOutcome: 'scripts/research/v4-evidence/spy-500-v4-outcome-preview-2013q1.json',
  corrections: 'scripts/research/v4-identity-corrections-2013q1.json',
}
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const read = (root, rel) => JSON.parse(readFileSync(resolve(root, rel), 'utf8'))
// Hash the LF form stored in Git, not a platform checkout's CRLF conversion.
const fileSha = (root, rel) => sha256(readFileSync(resolve(root, rel), 'utf8').replace(/\r\n/g, '\n'))

function scoreView (score) {
  return {
    decision: score.decision,
    decisionBasis: score.decisionBasis,
    failedGates: score.failedGates,
    primary: {
      estimate: score.primaryEstimand.estimate,
      lower95: score.primaryEstimand.lower95,
      upper95: score.primaryEstimand.upper95,
      clusters: score.primaryEstimand.clusters,
      passes: score.primaryEstimand.passes,
    },
    secondary: {
      signals: score.secondaryComparator.signals,
      resolved: score.secondaryComparator.resolved,
      rate: score.secondaryComparator.rate,
    },
    sample: score.sample,
    gates: Object.fromEntries(Object.entries(score.safetyGates).map(([key, value]) => [key, { observed: value.observed, threshold: value.threshold, passes: value.passes }])),
    missedOpportunity: {
      supported: score.safetyGates.maximumMissedOpportunityRegression.supported,
      candidateMissed: score.safetyGates.maximumMissedOpportunityRegression.candidateMissed,
      baselineMissed: score.safetyGates.maximumMissedOpportunityRegression.baselineMissed,
      candidateMissedRate: score.safetyGates.maximumMissedOpportunityRegression.candidateMissedRate,
      baselineMissedRate: score.safetyGates.maximumMissedOpportunityRegression.baselineMissedRate,
    },
  }
}

export function buildRescoreSummary (root = process.cwd()) {
  const wiki = read(root, FILES.wiki)
  const correctedQuotes = read(root, FILES.correctedQuotes)
  const correctedEntry = read(root, FILES.correctedEntry)
  const correctedOutcome = read(root, FILES.correctedOutcome)
  const correctedScore = read(root, FILES.correctedScore)
  const originalScore = read(root, FILES.originalScore)
  const originalEntry = read(root, FILES.originalEntry)
  const originalOutcome = read(root, FILES.originalOutcome)
  const corrections = read(root, FILES.corrections).corrections
  if (wiki.counts.verifiedCommonMissing !== 2 || wiki.counts.verifiedCommonDiffering !== 9) throw new Error('WIKI cross-check evidence changed')
  if (!wiki.archiveVerified || wiki.source.archiveObjectMd5 !== '351e06d74790417d90fadbe8ed2b642d') throw new Error('WIKI archive provenance changed')
  if (correctedQuotes.correctionsApplied.length !== 5) throw new Error('Corrected quote evidence does not replace five rows')
  const oldBy = new Map(originalEntry.rows.map((row) => [row.ticker, row]))
  const newBy = new Map(correctedEntry.rows.map((row) => [row.ticker, row]))
  const oldOutcome = new Map(originalOutcome.rows.map((row) => [row.ticker, row]))
  const newOutcome = new Map(correctedOutcome.rows.map((row) => [row.ticker, row]))
  const rows = corrections.map((item) => {
    const oldTicker = item.settlementTicker
    const newTicker = item.correctSecurity.ticker
    const before = oldBy.get(oldTicker)
    const after = newBy.get(newTicker)
    const beforeOutcome = oldOutcome.get(oldTicker)
    const afterOutcome = newOutcome.get(newTicker)
    return {
      settlementTicker: oldTicker, settlementCusip: item.settlementCusip,
      correctTicker: newTicker, correctCik: item.correctSecurity.cik, correctCusip: item.correctSecurity.cusip,
      originalPriceUSD: before?.price ?? null,
      correctedPriceUSD: after?.price ?? null,
      priceSource: wiki.corrections[newTicker],
      before: before ? { cik: before.cik, price: before.price, v3Value: before.v3?.status === 'ok' ? before.v3.value : null, v4Value: before.v4?.status === 'ok' ? before.v4.value : null, v4PointEstimateAllowed: before.v4?.pointEstimateAllowed === true, v43Signal: before.v4?.signal === true } : null,
      after: after ? { cik: after.cik, price: after.price, v3Value: after.v3?.status === 'ok' ? after.v3.value : null, v4Value: after.v4?.status === 'ok' ? after.v4.value : null, v4PointEstimateAllowed: after.v4?.pointEstimateAllowed === true, v43Signal: after.v4?.signal === true } : null,
      outcomeBefore: beforeOutcome?.classification ?? null,
      outcomeAfter: afterOutcome?.classification ?? null,
    }
  })
  const oldScore = scoreView(originalScore)
  const newScore = scoreView(correctedScore)
  const changed = {
    primaryEstimateSame: oldScore.primary.estimate === newScore.primary.estimate && oldScore.primary.lower95 === newScore.primary.lower95,
    v3Estimates: [oldScore.sample.v3Estimates, newScore.sample.v3Estimates],
    v3PositiveSignals: [oldScore.sample.v3PositiveSignals, newScore.sample.v3PositiveSignals],
    v43Signals: [oldScore.sample.v43Signals, newScore.sample.v43Signals],
    v43UnresolvedShare: [oldScore.sample.v43UnresolvedShare, newScore.sample.v43UnresolvedShare],
    supportedOpportunities: [oldScore.missedOpportunity.supported, newScore.missedOpportunity.supported],
    missedOpportunityRate: [oldScore.missedOpportunity.candidateMissedRate, newScore.missedOpportunity.candidateMissedRate],
    refusalRate: [oldScore.sample.v3Estimates, newScore.sample.v3Estimates].map((estimates) => (149 - estimates) / 149),
    failedGates: [oldScore.failedGates, newScore.failedGates],
  }
  return {
    schemaVersion: 1,
    role: 'v4-option3-spy-2013q1-corrected-identity-rescore-summary',
    status: 'provisional-corrected-rescore-using-verified-wiki-same-date-close',
    auditedAt: '2026-12-20',
    decisionAt: '2013-05-31',
    settlementSession: '2013-06-03',
    originalArtifacts: Object.fromEntries(Object.entries(FILES).map(([key, rel]) => [key, { file: rel, sha256: fileSha(root, rel) }])),
    priceSource: {
      kind: 'verified-unadjusted-wiki-same-session-close',
      archiveMirror: wiki.source.mirror,
      archiveObjectMd5: wiki.source.archiveObjectMd5,
      archiveObjectSha256: wiki.source.archiveObjectSha256,
      archiveEnd: wiki.source.archiveEnd,
      archiveFileNotCommitted: 'tmp-sec-fsds/quandl-wiki-prices.zip (463,184,323 bytes; hash verified; mirror is the public Kaggle WIKI object used elsewhere in this repository)',
      session: '2013-05-31',
      settlementArchiveStillPending: 'cnsfails201306a.zip is absent locally and re-download returned HTTP 403; preregistered hash is bced5f9c79d0a473d87e6c8962b16f5220b09012b2d466fdfcd7fcf38f0897c8.',
      crossCheck: { verifiedCommonRows: 144, matchesWithinHalfCent: 133, differing: 9, missingTickers: wiki.verifiedCommonMissing, note: 'Same-date WIKI close is a verified alternative source, not the missing settlement previous close. 9 of 144 verified rows differ by USD 0.01-0.17; re-run when the settlement archive is recovered.' },
    },
    corrections: rows,
    correctedScore: newScore,
    originalScore: oldScore,
    changed,
    conclusion: {
      correctedVerdict: newScore.decision,
      primaryStillPasses: newScore.primary.passes === true && newScore.failedGates.length === 0,
      summary: 'With the five wrong settlement rows replaced by the correct ordinary security and verified 2013-05-31 WIKI unadjusted closes, the primary estimate and lower bound are unchanged (8.5507pp / +0.5997pp; 46 resolved / 30 candidate), the decision remains shadow and all nine gates pass. Supported opportunities fall from 5 to 4 because BNY (fund) becomes BK (BNY Mellon common, continuation-dependent at 30.06); missed-opportunity rate falls from 0.60 to 0.50. v3 estimates rise 124 to 125 (BHI enters), v4.3 signals fall 32 to 31, refusal falls 16.78% to 16.11%, unresolved share falls 6.25% to 3.23%.',
      caveats: [
        'Provisional: corrected row prices come from the verified WIKI same-session archive, not the missing 2013-06-03 settlement extract (cnsfails201306a.zip, HTTP 403); 9 of the 144 unchanged rows differ between the two sources by up to USD 0.17.',
        'The earlier CCZ-removal sensitivity (lower95 = 0) was a removal diagnostic; after restoring the correct CMCSA row, the primary lower bound returns to +0.5997pp.',
        'BHI (CIK 808362) enters estimates but has no local 10-year outcome facts; its outcome stays insufficient-evidence and it is not a signal.',
        'Original protocol, score, decision and evidence files are unchanged; this summary is an appended, versioned re-score.',
      ],
    },
  }
}

export function verifyRescoreSummary (root = process.cwd()) {
  const expected = JSON.stringify(buildRescoreSummary(root), null, 2) + '\n'
  const committed = readFileSync(resolve(root, SUMMARY_OUT), 'utf8')
  return { ok: committed === expected, status: 'provisional-corrected-rescore-using-verified-wiki-same-date-close' }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-identity-rescore-summary.mjs')) {
  const root = process.cwd()
  if (process.argv.includes('--check')) {
    const result = verifyRescoreSummary(root)
    process.stdout.write(JSON.stringify(result) + '\n')
    if (!result.ok) process.exitCode = 1
  } else {
    const report = buildRescoreSummary(root)
    writeFileSync(resolve(root, SUMMARY_OUT), JSON.stringify(report, null, 2) + '\n')
    process.stdout.write(JSON.stringify({ out: SUMMARY_OUT, status: report.status, decision: report.correctedScore.decision, failedGates: report.correctedScore.failedGates, changed: report.changed }) + '\n')
  }
}
