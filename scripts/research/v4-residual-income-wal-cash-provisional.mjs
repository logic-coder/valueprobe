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
// The series was derived against the 2026-12-24 v4 artifact. Its source hashes
// are frozen evidence, not pointers to the current publication batch.
const FROZEN_V4_SHA256 = 'c41e9c7262e338cf7a69f5ceda9ae317dcde2ff8e22c345d934cf952ec58f967'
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
    status: 'sensitivity-only-rejected-from-primary-capex-count',
    countedInProtocolGradeCoverage: false,
    countedInMainDerivedEvidence: false,
    disposition: 'sensitivity-only-not-a-capex-extension',
    symbol: evidence.symbol,
    cik: evidence.cik,
    source: { evidence: WAL_EVIDENCE_PATH, evidenceSha256: sha(evidenceText), v4: V4_PATH, v4Sha256: FROZEN_V4_SHA256, ledger: LEDGER_PATH, ledgerSha256: sha(readText(LEDGER_PATH)), mainDerived: CASH_PER_SHARE_PATH, mainDerivedSha256: sha(readText(CASH_PER_SHARE_PATH)) },
    entryShares: evidence.entryShares,
    filingCrossCheck: evidence.filingCheck ?? null,
    method: 'For each fiscal year 2016-2025 use the first-filed 10-K annual-duration value for net cash from operating activities and PaymentsForProceedsFromProductiveAssets; divide totals by the fixed latest pre-decision EntityCommonStockSharesOutstanding. FCF is round4(rawOCF/share - rawCapex/share). This uses current entry shares, not historical weighted shares.',
    definitionWarning: 'REJECTED from the primary CFO-minus-capex count after independent review: the only matched capex concept is us-gaap:PaymentsForProceedsFromProductiveAssets, and the original FY2025 10-K line explicitly says Purchase of premises, equipment, and other assets, net. It is net of sales/disposal proceeds, so it computes CFO - purchases + disposal proceeds, not CFO - gross capex, and is not comparable to the 23 counted gross series. Retained as a sensitivity-only net productive-asset reinvestment construct.',
    rows,
    summary: { fiscalYearRows: rows.length, mainDerivedCountedSeries: protocolGradeCount, candidateSignals, requiredResolvedFor30SignalCohort: requiredResolved, shortfallAfterRejection: Math.max(0, requiredResolved - protocolGradeCount), countedInMainDerivedEvidence: false },
    limitations: [
      'NOT included in the counted per-share evidence: sensitivity-only after independent review rejected the net-of-proceeds construct.',
      'First-filed selection uses earliest filed 10-K for each exact Jan-Dec fiscal year; source facts 2016-2025 only used as source-depth audit.',
      'No snapshot installation, ledger/protocol change, outcome read or score.',
      'Rejected because PaymentsForProceedsFromProductiveAssets nets sales/disposal proceeds; acceptance would change cfo-minus-capex to cfo-minus-net-purchases. Could be reported separately as a net reinvestment sensitivity only.'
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
