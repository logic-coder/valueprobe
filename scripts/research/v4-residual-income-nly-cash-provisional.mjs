#!/usr/bin/env node
// Provisional NLY financial cash series from SEC first-filed facts.
// Capex = gross cash purchases of direct mortgage servicing rights (MSR).
// It is a one-issuer long-lived operating-asset definition extension; not
// counted until reviewed and pre-registered. Not written to snapshot.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const NLY_EVIDENCE_PATH = 'scripts/research/v4-evidence/v4-residual-income-nly-sec-first-filed-cashfacts-2026-12-28.json'
export const NLY_PROVISIONAL_PATH = 'docs/evidence/v4-residual-income-nly-cash-provisional-2026-12-28.json'
const V4_PATH = 'public/data/intrinsic/v4.json'
// The series was derived against the 2026-12-24 v4 artifact. Its source hashes
// are frozen evidence, not pointers to the current publication batch.
const FROZEN_V4_SHA256 = 'c41e9c7262e338cf7a69f5ceda9ae317dcde2ff8e22c345d934cf952ec58f967'
const LEDGER_PATH = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
const CASH_PER_SHARE_PATH = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')
const round4 = (value) => Math.round(value * 10000) / 10000

export function buildNlyCashProvisional () {
  const evidenceText = readText(NLY_EVIDENCE_PATH)
  const evidence = JSON.parse(evidenceText)
  const v4 = readJson(V4_PATH)
  const ledger = readJson(LEDGER_PATH)
  const mainDerived = readJson(CASH_PER_SHARE_PATH)
  const ledgerRow = ledger.rows.find((row) => row.symbol === evidence.symbol)
  if (!ledgerRow?.candidateSignal) throw Error('NLY is no longer a candidate signal')
  const units = v4.entries[evidence.symbol]?.inputs?.unitBasis
  if (!units || units.reportingCurrency !== 'USD' || units.perShareCurrency !== 'USD' || units.perShareToQuoteFx !== 1) throw Error('NLY is not USD-to-USD per-share unit basis')
  const shares = evidence.entryShares.val
  const rows = evidence.ocf.map((ocf, index) => {
    const capex = evidence.capex[index]
    if (ocf.fiscalYear !== capex.fiscalYear) throw Error('NLY fact years misalign')
    const rawOcf = Number(ocf.val) / shares
    const rawCapex = Math.abs(Number(capex.val)) / shares
    return {
      date: ocf.fiscalYear + '-12',
      reportDate: ocf.end,
      operatingCashFlowPerShare: round4(rawOcf),
      capexPerShare: round4(rawCapex),
      freeCashFlowPerShare: round4(rawOcf - rawCapex),
      ocfFiling: { filed: ocf.filed, accn: ocf.accn, form: ocf.form, concept: ocf.concept },
      capexFiling: { filed: capex.filed, accn: capex.accn, form: capex.form },
      capexLineItem: 'Payments on purchases of MSR (gross investing cash outflow)',
    }
  })
  const beforeCount = mainDerived.summary.candidateSignalsWithComplete2016to2025Cash
  const required = mainDerived.summary.requiredResolvedFor30SignalCohort
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-nly-cash-provisional-series',
    generatedAt: '2026-12-28',
    status: 'accepted-into-main-derived-evidence-after-protocol-amendment3',
    countedInMainDerivedEvidence: true,
    acceptedAt: '2026-12-28T01:34:17.000Z',
    symbol: evidence.symbol,
    cik: evidence.cik,
    source: { evidence: NLY_EVIDENCE_PATH, evidenceSha256: sha(evidenceText), v4: V4_PATH, v4Sha256: FROZEN_V4_SHA256, ledger: LEDGER_PATH, ledgerSha256: sha(readText(LEDGER_PATH)), mainDerived: CASH_PER_SHARE_PATH, mainDerivedSha256: sha(readText(CASH_PER_SHARE_PATH)) },
    entryShares: evidence.entryShares,
    method: 'For fiscal 2016-2025 use the first-filed 10-K annual operating cash flow and direct MSR purchase cash outflow. FY2016 OCF is the original NetCashProvidedByUsedInOperatingActivitiesContinuingOperations value; FY2017-2025 from NetCashProvidedByUsedInOperatingActivities. Capex = us-gaap:PaymentsToAcquireMortgageServicingRightsMSR (gross cash paid). Divide both USD totals by fixed latest pre-decision DEI shares; FCF=round4(rawOCF/share-rawCapex/share).',
    definitionWarning: 'NLY capex here = gross cash purchases of direct mortgage servicing rights (MSR), reported in investing activities as Payments on purchases of MSR. MSR is a long-lived contractual operating asset in NLY reporting segment; it is not generic property/equipment capex. This is a post-hoc outcome-unseen one-issuer definition extension, not comparable to the base21/ALLY series. Direct-MSR-only: does NOT include the separate FY2025 $32.24m Payments on purchases of interests in MSR or noncash Transfers/Sales.',
    ocfRestatementWarning: evidence.ocfRestatementWarning,
    scopeNotes: evidence.scope,
    rows,
    summary: { fiscalYearRows: rows.length, mainDerivedCountedSeries: beforeCount, baseTwentyOneCount: mainDerived.summary.baseTwentyOneCount, acceptedDefinitionExtensionCount: mainDerived.summary.acceptedDefinitionExtensionCount, candidateSignals: mainDerived.summary.candidateSignals, requiredResolvedFor30SignalCohort: required, shortfallAfterAcceptance: mainDerived.summary.minimumMoreResolvedNeeded, outcomeResolved: 0, gatePassed: false },
    limitations: [
      'Included in main derived per-share evidence through protocol amendment3 (2026-12-28T01:34:17.000Z): counted derived series23 equals the 23 required resolved outcomes arithmetically, but outcomeResolved=0 and gatePassed=false; this is not validation.',
      'First-filed OCF for 2016/2017 uses original FY2016/FY2017 values 6,855.863m / 6,932.239m; 2018/19 restated those to 1,580.863m / 1,632.239m after ASU 2016-15. OutcomeVersion requires first-filed; the discontinuity is a construct-validity warning, not hidden.',
      'Direct MSR-only definition excludes payments on purchases of interests in MSR (FY2025 32.24m), noncash MSR transfers (28.072m FY2025), sales proceeds, and corporate acquisitions; amounts disclosed in scopeNotes.',
      'No snapshot installation, ledger change, outcome read or score; thresholds/membership/discount unchanged; confirmatory=false.',
    ],
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildNlyCashProvisional()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(NLY_PROVISIONAL_PATH) !== text) throw Error('NLY provisional cash series is stale')
    console.log(JSON.stringify({ ok: true, summary: out.summary, first: out.rows[0], last: out.rows.at(-1) }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, NLY_PROVISIONAL_PATH), text)
    console.log(JSON.stringify({ summary: out.summary, first: out.rows[0], last: out.rows.at(-1) }, null, 2))
  }
}
