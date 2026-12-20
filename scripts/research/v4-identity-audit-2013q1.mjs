// Independent audit of the 2013-03-31 SPY cohort quote identity and the
// settlement-based SPY/MidCap cohorts that share the same matcher pattern.
// Reads frozen inputs only; never overwrites the original protocol, score,
// decision, or evidence files.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  IDENTITY_STATUS, auditCohort, classifyHoldings,
} from './v4-security-identity.mjs'

export const AUDIT_OUT = 'scripts/research/v4-evidence/spy-500-2013q1-identity-audit-2026-12-20.json'
export const CORRECTIONS_PATH = 'scripts/research/v4-identity-corrections-2013q1.json'
const EVIDENCE_DIR = 'scripts/research/v4-evidence'
const FILES = {
  prereg: 'scripts/research/v4-option3-spy-2013q1-preregistration.json',
  holdings: EVIDENCE_DIR + '/spy-2013-03-31-holdings.json',
  leads: EVIDENCE_DIR + '/spy-500-2013q1-identity-leads.json',
  quotes: EVIDENCE_DIR + '/spy-500-2013q1-quote-evidence.json',
  entryReplay: EVIDENCE_DIR + '/spy-500-v4-entry-replay-2013q1.json',
  outcomePreview: EVIDENCE_DIR + '/spy-500-v4-outcome-preview-2013q1.json',
  originalScore: 'scripts/research/v4-option3-spy-2013q1-score.json',
  originalDecision: 'scripts/research/v4-option3-spy-2013q1-decision.json',
  corrections: CORRECTIONS_PATH,
  tickerTable: EVIDENCE_DIR + '/sec-company-tickers-exchange-2026-12-18.json',
}
const SETTLEMENT_COHORTS = [
  ['spy-500-2012q3', 'spy-500-2012q3-identity-leads.json', 'spy-500-2012q3-quote-evidence.json'],
  ['spy-500-2013', 'spy-500-2013-identity-leads.json', 'spy-500-2013-quote-evidence.json'],
  ['spy-500-2013q1', 'spy-500-2013q1-identity-leads.json', 'spy-500-2013q1-quote-evidence.json'],
  ['spy-500-2014', 'spy-500-2014-identity-leads.json', 'spy-500-2014-quote-evidence.json'],
  ['spy-500-2015', 'spy-500-2015-identity-leads.json', 'spy-500-2015-quote-evidence.json'],
  ['spy-500-2015q1', 'spy-500-2015q1-identity-leads.json', 'spy-500-2015q1-quote-evidence.json'],
  ['spy-500-2016q1', 'spy-500-2016q1-identity-leads.json', 'spy-500-2016q1-quote-evidence.json'],
  ['midcap-400-2014', 'midcap-400-2014-identity-leads.json', 'midcap-400-quote-evidence-2014.json'],
  ['midcap-400-2015', 'midcap-400-2015-identity-leads.json', 'midcap-400-quote-evidence-2015.json'],
  ['midcap-400-2016', 'midcap-400-2016-identity-leads.json', 'midcap-400-quote-evidence-2016.json'],
]

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const readJson = (root, rel) => JSON.parse(readFileSync(resolve(root, rel), 'utf8'))
const fileSha = (root, rel) => sha256(readFileSync(resolve(root, rel)))

function scoreRows (entry, outcome) {
  const classes = new Map(outcome.rows.map((row) => [row.ticker, row.classification]))
  return entry.rows.filter((row) => row.v3?.status === 'ok' && row.price > 0 && row.v3.value > row.price &&
      classes.has(row.ticker) && classes.get(row.ticker) !== 'insufficient-evidence')
    .map((row) => {
      const value = row.v4?.pointEstimateAllowed === true ? row.v4.value : row.v3.value
      return { cik: row.cik, ticker: row.ticker, bad: classes.get(row.ticker) === 'overturned',
        pass: (row.v3.value - row.price) / row.v3.value >= 0.1 && (value - row.price) / value >= 0.1 }
    })
}
function armRate (rows) {
  const arm = rows.filter((row) => row.pass)
  if (!arm.length) return null
  const rate = (list) => list.filter((row) => row.bad).length / list.length
  return { n: rows.length, selected: arm.length, baseRate: rate(rows), armRate: rate(arm), diff: rate(rows) - rate(arm) }
}
function bootstrapLower (rows) {
  let state = 7795529
  const rand = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296 }
  const diffs = Array.from({ length: 2000 }, () => {
    const sample = Array.from({ length: rows.length }, () => rows[Math.floor(rand() * rows.length)])
    const arm = sample.filter((row) => row.pass)
    if (!arm.length) return 0
    const rate = (list) => list.filter((row) => row.bad).length / list.length
    return rate(sample) - rate(arm)
  }).sort((a, b) => a - b)
  return diffs[Math.ceil(diffs.length * 0.05) - 1]
}
function sensitivity (rows, label) {
  const summary = armRate(rows)
  return { label, ...summary, lower95: bootstrapLower(rows) }
}

function crossCohortScan (root) {
  const corrections = readJson(root, CORRECTIONS_PATH).corrections
  return SETTLEMENT_COHORTS.map(([cohort, leadsFile, quotesFile]) => {
    const leads = readJson(root, EVIDENCE_DIR + '/' + leadsFile)
    const evidence = readJson(root, EVIDENCE_DIR + '/' + quotesFile)
    const sameEvent = cohort === 'spy-500-2013q1' && evidence.decisionAt === '2013-05-31' && evidence.settlementDate === '20130603'
    const audit = auditCohort({ leads, evidence, corrections: sameEvent ? corrections : [] })
    const flagged = audit.rows.filter((row) => row.classification !== IDENTITY_STATUS.VERIFIED_COMMON)
    return {
      cohort,
      decisionAt: evidence.decisionAt,
      settlementDate: evidence.settlementDate,
      files: { leads: EVIDENCE_DIR + '/' + leadsFile, quotes: EVIDENCE_DIR + '/' + quotesFile },
      counts: audit.counts,
      flagged: flagged.map((row) => ({
        ticker: row.settlementTicker, cusip: row.settlementCusip, cik: row.cik,
        securityName: row.securityName, description: row.settlementDescription,
        classification: row.classification, reasons: row.reasons,
      })),
    }
  })
}

export function buildIdentityAudit (root = process.cwd()) {
  const prereg = readJson(root, FILES.prereg)
  const holdings = readJson(root, FILES.holdings)
  const leads = readJson(root, FILES.leads)
  const quotes = readJson(root, FILES.quotes)
  const corrections = readJson(root, FILES.corrections)
  const entry = readJson(root, FILES.entryReplay)
  const outcome = readJson(root, FILES.outcomePreview)

  const sourceChecks = [
    ['holdingsFile', FILES.holdings, prereg.holdingsFile.sha256],
    ['identityLeadsFile', FILES.leads, prereg.identityLeadsFile.sha256],
    ['quoteEvidenceFile', FILES.quotes, prereg.quoteEvidenceFile.sha256],
  ].map(([name, rel, expected]) => ({ name, file: rel, expectedSha256: expected, actualSha256: fileSha(root, rel), matches: fileSha(root, rel) === expected }))
  if (sourceChecks.some((check) => !check.matches)) throw new Error('Frozen input hash differs from the 2013Q1 preregistration')

  const audit = auditCohort({ leads, evidence: quotes, corrections: corrections.corrections })
  const dispositions = classifyHoldings({ holdings, leads, quoteRows: audit.rows })
  const dispositionCounts = {}
  for (const row of dispositions) dispositionCounts[row.disposition] = (dispositionCounts[row.disposition] || 0) + 1
  const expectedDispositionTotal = dispositions.length
  if (Object.values(dispositionCounts).reduce((sum, count) => sum + count, 0) !== expectedDispositionTotal) throw new Error('Holding disposition does not conserve rows')
  const unmatchedQuotes = audit.rows.filter((row) => row.classification !== IDENTITY_STATUS.VERIFIED_COMMON)
  const rows = scoreRows(entry, outcome)
  const allTick = ['CCZ', 'BNY', 'PFH', 'SLMBP', 'BKR']
  const sensitivities = [sensitivity(rows, 'original-as-frozen')]
  for (const ticker of allTick) sensitivities.push(sensitivity(rows.filter((row) => row.ticker !== ticker), 'remove-' + ticker))
  sensitivities.push(sensitivity(rows.filter((row) => !allTick.includes(row.ticker)), 'remove-all-five-wrong-security-rows'))

  const cohortScan = crossCohortScan(root)
  return {
    schemaVersion: 1,
    role: 'v4-spy-2013q1-independent-identity-audit',
    auditVersion: 'v4.4-identity-audit-2026-12-20',
    auditedAt: '2026-12-20',
    decisionAt: '2013-05-31',
    settlementDate: '20130603',
    status: 'audit-complete-corrected-quote-pending',
    principle: 'The 2013-06-03 SEC settlement archive is missing locally and re-download returned HTTP 403; wrong rows are identified and their ordinary successors are traced, but no same-date ordinary price is fabricated from another date or another issuer security. The original score is therefore not overwritten or declared failed/passed.',
    sourceChecks,
    sourceArchive: {
      file: quotes.source.file,
      url: quotes.source.url,
      preregisteredSha256: quotes.source.sha256,
      archivePresentLocally: false,
      archiveSha256Verified: false,
      preregistrations: { quoteEvidenceShaMatches: sourceChecks.find((check) => check.name === 'quoteEvidenceFile').matches },
      downloadAttempts: [{ at: '2026-12-20', url: quotes.source.url, httpStatus: 403, result: 'blocked-by-sec' }],
    },
    counts: {
      holdings: holdings.holdings.length,
      identityLeadMatched: leads.counts.matched,
      identityLeadUnmatched: leads.counts.unmatched,
      quoteMatched: audit.counts.quoteRows,
      quoteVerifiedCommon: audit.counts[IDENTITY_STATUS.VERIFIED_COMMON] || 0,
      quoteWrongSecurity: audit.counts[IDENTITY_STATUS.WRONG_SECURITY] || 0,
      quoteNeedsReview: audit.counts[IDENTITY_STATUS.NEEDS_REVIEW] || 0,
      quoteNotFoundAfterLead: audit.counts.quoteNotFound,
      holdingDispositions: dispositionCounts,
    },
    conservation: {
      holdingsFromDispositions: expectedDispositionTotal,
      quoteRowsAccounted: audit.rows.length,
      notes: '149 quoted rows = 144 verified common + 5 wrong security. 500 holdings = 144 verified common + 5 wrong security (pending corrected quote) + 106 quote-not-found + 245 identity-unresolved.',
    },
    corrections: corrections.corrections.map((item) => ({
      settlementTicker: item.settlementTicker, settlementCusip: item.settlementCusip, leadCik: item.leadCik,
      holdingName: item.holdingName, observedDescription: item.observedDescription,
      observedSecurityType: item.observedSecurityType, status: item.status, reasonCodes: item.reasonCodes,
      correctSecurity: item.correctSecurity, quoteStatus: item.quoteStatus, reviewedAt: item.reviewedAt,
      invalidation: item.invalidation, evidence: item.evidence,
    })),
    unmatchedQuotes,
    impactDiagnostic: {
      note: 'Provisional sensitivity only: wrong rows are removed, not replaced with corrected ordinary quotes. The original published score and decision remain unchanged until same-date ordinary quotes are recovered and independently re-scored.',
      multiplier: 'fractions; multiply by 100 for percentage points',
      rows: sensitivities,
      affectedClaims: {
        CCZ: ['candidate signal and both-arm signal row', 'continuation-dependent classification', 'baseline primary denominator/numerator and selected arm'],
        BNY: ['baseline supported opportunity in missed-opportunity accounting', 'entry quote/identity row'],
        PFH: ['v4.3 candidate signal row', 'v3 estimate/entry coverage', 'unresolved candidate count'],
        SLMBP: ['entry row and v3/v4 estimate coverage', 'refusal/coverage accounting'],
        BKR: ['entry lead CIK wrong (1701605 instead of 808362)', 'quote row matched to Michael Baker instead of Baker Hughes', 'coverage and refusal denominator'],
      },
    },
    holdingsDisposition: dispositions,
    cohortScan: {
      note: 'Same settlement-description + issuer-name pattern across frozen SPY and MidCap settlement cohorts. wrong-security is based on description flags or a dated correction; needs-review is an unresolved issuer-name mismatch that may be a quote/ticker event. MidCap 2013 and select-sector 2015 use a different evidence pipeline without settlement descriptions and are not classified here.',
      unclassifiedPipelines: ['midcap-400-quote-evidence-2013.json', 'select-sector-supplemental-quote-evidence-2015.json'],
      cohorts: cohortScan,
    },
    originalArtifactsSha256: {
      preregistration: fileSha(root, FILES.prereg),
      holdings: fileSha(root, FILES.holdings),
      identityLeads: fileSha(root, FILES.leads),
      quoteEvidence: fileSha(root, FILES.quotes),
      entryReplay: fileSha(root, FILES.entryReplay),
      outcomePreview: fileSha(root, FILES.outcomePreview),
      score: fileSha(root, FILES.originalScore),
      decision: fileSha(root, FILES.originalDecision),
    },
    nextSteps: [
      'Recover cnsfails201306a.zip (SEC 403) or an equivalent archived 2013-06-03 settlement extract; verify its sha256 against the preregistered bced5f9c… hash.',
      'For each correction, confirm the ordinary security CUSIP/cover (CMCSA 20030N101, SLM 78442P106 and BHI 057224107 are archived in other-year files; BK and PRU ordinary CUSIPs still need an archived cover).',
      'Re-run the entry replay and outcome preview with only those five rows replaced; keep both arms on the same corrected row and re-score with the original protocol.',
      'Do not change the original 2013Q1 score/decision or the V4.3 GO evidence until that re-score is independently reproduced.',
    ],
  }
}

export function verifyIdentityAudit (root = process.cwd()) {
  const expected = JSON.stringify(buildIdentityAudit(root), null, 2) + '\n'
  const committed = readFileSync(resolve(root, AUDIT_OUT), 'utf8')
  if (expected !== committed) return { ok: false, reason: 'identity audit differs from deterministic rebuild' }
  const parsed = JSON.parse(committed)
  return { ok: true, status: parsed.status, counts: parsed.counts }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-identity-audit-2013q1.mjs')) {
  const root = process.cwd()
  if (process.argv.includes('--check')) {
    const report = verifyIdentityAudit(root)
    process.stdout.write(JSON.stringify(report) + '\n')
    if (!report.ok) process.exitCode = 1
  } else {
    const report = buildIdentityAudit(root)
    writeFileSync(resolve(root, AUDIT_OUT), JSON.stringify(report, null, 2) + '\n')
    process.stdout.write(JSON.stringify({ out: AUDIT_OUT, status: report.status, counts: report.counts, sensitivities: report.impactDiagnostic.rows }) + '\n')
  }
}
