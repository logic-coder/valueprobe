#!/usr/bin/env node
// Provisional twentieth residual-income cash series for NYSE:WAL from SEC
// first-filed 10-K facts. It is NOT counted in the protocol-grade per-share dataset because
// the available capex concept is net of disposal proceeds. No snapshot write.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const WAL_EVIDENCE_PATH = 'scripts/research/v4-evidence/v4-residual-income-wal-sec-first-filed-cashfacts-2026-12-26.json'
export const WAL_PROVISIONAL_PATH = 'docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json'
const V4_PATH = 'public/data/intrinsic/v4.json'
const LEDGER_PATH = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
const CASH_PER_SHARE_PATH = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')
const round4 = (value) => Math.round(value * 10000) / 10000

export function buildWalCashProvisional () {
  const evidenceText = readText(WAL_EVIDENCE_PATH)
  const evidence = JSON.parse(evidenceText)
  const v4 = readJson(V4_PATH)
  const ledger = readJson(LEDGER_PATH)
  const mainDerived = readJson(CASH_PER_SHARE_PATH)
  const protocolGradeCount = mainDerived.summary.candidateSignalsWithComplete2016to2025Cash
  const candidateSignals = mainDerived.summary.candidateSignals
  const requiredResolved = mainDerived.summary.requiredResolvedFor30SignalCohort
  const ledgerRow = ledger.rows.find((row) => row.symbol === evidence.symbol)
  if (!ledgerRow?.candidateSignal) throw Error('WAL is no longer a candidate signal')
  const units = v4.entries[evidence.symbol]?.inputs?.unitBasis
  if (!units || units.reportingCurrency !== 'USD' || units.perShareCurrency !== 'USD' || units.perShareToQuoteFx !== 1) throw Error('WAL is not USD-to-USD per-share unit basis')
  const shares = evidence.entryShares.val
  const rows = evidence.ocf.map((ocf, index) => {
    const capex = evidence.capex[index]
    if (ocf.fiscalYear !== capex.fiscalYear) throw Error('WAL fact years misalign')
    const rawOcf = Number(ocf.val) / shares
    const rawCapex = Math.abs(Number(capex.val)) / shares
    return {
      date: ocf.fiscalYear + '-12',
      reportDate: ocf.end,
      operatingCashFlowPerShare: round4(rawOcf),
      capexPerShare: round4(rawCapex),
      freeCashFlowPerShare: round4(rawOcf - rawCapex),
      ocfFiling: { filed: ocf.filed, accn: ocf.accn, form: ocf.form },
      capexFiling: { filed: capex.filed, accn: capex.accn, form: capex.form },
    }
  })
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-wal-cash-provisional-series',
    generatedAt: '2026-12-26',
    status: 'provisional-not-counted-not-installed',
    countedInProtocolGradeCoverage: false,
    symbol: evidence.symbol,
    cik: evidence.cik,
    source: { evidence: WAL_EVIDENCE_PATH, evidenceSha256: sha(evidenceText), v4: V4_PATH, v4Sha256: sha(readText(V4_PATH)), ledger: LEDGER_PATH, ledgerSha256: sha(readText(LEDGER_PATH)), mainDerived: CASH_PER_SHARE_PATH, mainDerivedSha256: sha(readText(CASH_PER_SHARE_PATH)) },
    entryShares: evidence.entryShares,
    filingCrossCheck: evidence.filingCheck ?? null,
    method: 'For each fiscal year 2016-2025 use the first-filed 10-K annual-duration value for net cash from operating activities and PaymentsForProceedsFromProductiveAssets; divide totals by the fixed latest pre-decision EntityCommonStockSharesOutstanding. FCF is round4(rawOCF/share - rawCapex/share). This uses current entry shares, not historical weighted shares.',
    definitionWarning: 'The only matched capex concept is us-gaap:PaymentsForProceedsFromProductiveAssets, labeled Payments for (Proceeds from) Productive Assets. Its SEC description includes purchases, sales and disposals of property, plant and equipment and other productive assets including intangibles. It is possibly a net-of-proceeds amount and may not equal gross capex in the other candidates. Do not count it as protocol-grade comparable before checking the original filing line items or pre-registering a harmonized definition.',
    rows,
    summary: { fiscalYearRows: rows.length, countedInProtocolGrade: protocolGradeCount, candidateSignals, candidateSignalsWithProvisionalSeries: 1, candidateSignalsAfterProvisionalIncluded: protocolGradeCount + 1, requiredResolvedFor30SignalCohort: requiredResolved, minimumMoreResolvedIfCountedProvisional: Math.max(0, requiredResolved - protocolGradeCount - 1) },
    limitations: [
      'Not included in the protocol-grade per-share evidence or its counts; only a provisional extra lead.',
      'First-filed selection uses earliest filed 10-K for each exact Jan-Dec fiscal year; source facts 2016-2025 only used as source-depth audit.',
      'No snapshot installation, ledger/protocol change, outcome read or score.',
      'Need validate that SEC PaymentsForProceedsFromProductiveAssets is acceptable capex for the pre-registered annualCash construct and reconcile wording net/gross.'
    ],
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildWalCashProvisional()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(WAL_PROVISIONAL_PATH) !== text) throw Error('WAL provisional cash series is stale')
    console.log(JSON.stringify({ ok: true, summary: out.summary, last: out.rows.at(-1) }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, WAL_PROVISIONAL_PATH), text)
    console.log(JSON.stringify({ summary: out.summary, last: out.rows.at(-1) }, null, 2))
  }
}
