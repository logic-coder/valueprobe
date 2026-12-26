#!/usr/bin/env node
// Derive candidate outcome cash per share from fetched statement amounts,
// the frozen entry share count and the frozen per-share->quote FX.
// This is a read-only derived candidate dataset; it does not write snapshots,
// ledger rows, policy, or outcomes.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCashSourceCoverage, CASH_SOURCE_EVIDENCE_PATH, CASH_SOURCE_COVERAGE_PATH } from './v4-residual-income-cash-source-coverage.mjs'
import { buildShareCapitalCoverage, SHARE_CAPITAL_COVERAGE_PATH } from './v4-residual-income-share-capital-coverage.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const CASH_PER_SHARE_PATH = 'docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json'
const V4_PATH = 'public/data/intrinsic/v4.json'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')
const round4 = (value) => Math.round(value * 10000) / 10000

function byYear (raw) {
  const out = new Map()
  if (raw.kind === 'a-share') {
    for (const record of raw.records) {
      const year = String(record.REPORT_DATE ?? '').slice(0, 4)
      if (record.NETCASH_OPERATE != null && record.CONSTRUCT_LONG_ASSET != null) out.set(year, { ocf: record.NETCASH_OPERATE, capex: record.CONSTRUCT_LONG_ASSET, reportDate: String(record.REPORT_DATE).slice(0, 10) })
    }
  } else if (raw.kind === 'hk') {
    const temp = new Map()
    for (const record of raw.records) {
      const year = String(record.REPORT_DATE ?? '').slice(0, 4)
      if (!temp.has(year)) temp.set(year, { reportDate: String(record.REPORT_DATE).slice(0, 10) })
      temp.get(year)[record.STD_ITEM_NAME] = record.AMOUNT
    }
    for (const [year, record] of temp) {
      if (record['经营业务现金净额'] != null && record['购建固定资产'] != null) out.set(year, { ocf: record['经营业务现金净额'], capex: record['购建固定资产'], reportDate: record.reportDate })
    }
  }
  return out
}

export function buildCashPerShare () {
  const coverage = buildCashSourceCoverage()
  const shareCoverage = buildShareCapitalCoverage()
  const ledger = readJson('scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json')
  const v4 = readJson(V4_PATH)
  const rawEvidence = readJson(CASH_SOURCE_EVIDENCE_PATH)
  const completeSignals = coverage.details.filter((row) => row.candidateSignal && row.complete2016to2025).map((row) => row.symbol)
  const shareBySymbol = new Map(shareCoverage.details.map((row) => [row.symbol, row]))
  const records = []
  const symbols = []
  for (const symbol of completeSignals) {
    const share = shareBySymbol.get(symbol)
    if (!share || !(share.shareCapital > 0)) throw Error('Missing share capital for ' + symbol)
    const units = v4.entries[symbol]?.inputs?.unitBasis
    if (!units || !(units.perShareToQuoteFx > 0)) throw Error('Missing per-share-to-quote FX for ' + symbol)
    const fx = Number(units.perShareToQuoteFx)
    if (!units.reportingCurrency || units.reportingCurrency !== 'CNY') throw Error('This derived dataset expects CNY statement amounts for ' + symbol)
    const map = byYear(rawEvidence.rows[symbol])
    const entryRows = []
    for (let year = 2016; year <= 2025; year++) {
      const source = map.get(String(year))
      if (!source) throw Error('Incomplete source for ' + symbol + ' in ' + year)
      const ocfPerShare = round4(Number(source.ocf) / share.shareCapital * fx)
      const capexPerShare = round4(Math.abs(Number(source.capex)) / share.shareCapital * fx)
      entryRows.push({ date: String(year) + '-' + source.reportDate.slice(5, 7), reportDate: source.reportDate, operatingCashFlowPerShare: ocfPerShare, capexPerShare, freeCashFlowPerShare: round4(ocfPerShare - capexPerShare) })
    }
    symbols.push(symbol)
    records.push({
      symbol,
      shareCapitalSourceSymbol: share.shareCapitalSourceSymbol,
      shareCapital: share.shareCapital,
      shareCapitalReportDate: share.reportDate,
      shareCapitalNoticeDate: share.noticeDate,
      reportingCurrency: units.reportingCurrency,
      perShareCurrency: units.perShareCurrency,
      perShareToQuoteFx: fx,
      candidateSignal: true,
      rows: entryRows,
      source: {
        cashEvidence: CASH_SOURCE_EVIDENCE_PATH,
        researchPaper: 'cashPerShare = raw annual statement amount / latest-pit entry share capital * frozen perShareToQuoteFx; both arms/common outcome uses fixed entry shares (not historical weighted shares)',
      },
    })
  }
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-cash-per-share-derived-candidate',
    generatedAt: '2026-12-26',
    status: 'derived-candidate-not-written-to-snapshot',
    windows: { sourceDepthAudit: '2016-2025', outcomeWindow: 'not-an-outcome-window' },
    source: {
      cashSourceCoverage: CASH_SOURCE_COVERAGE_PATH,
      cashSourceCoverageSha256: sha(readText(CASH_SOURCE_COVERAGE_PATH)),
      shareCapitalCoverage: SHARE_CAPITAL_COVERAGE_PATH,
      shareCapitalCoverageSha256: sha(readText(SHARE_CAPITAL_COVERAGE_PATH)),
      v4: V4_PATH,
      v4Sha256: sha(readText(V4_PATH)),
    },
    formula: 'operatingCashFlowPerShare = NETCASH_OPERATE / shareCapital * perShareToQuoteFx; capexPerShare = abs(CONSTRUCT_LONG_ASSET or 购建固定资产) / shareCapital * perShareToQuoteFx; freeCashFlowPerShare = operatingCashFlowPerShare - capexPerShare. Share capital is fixed at latest-pit decision-date A-share balance-sheet SHARE_CAPITAL; for HK same-issuer mapping via ledger issuerKey.',
    caveats: [
      'Raw provider-normalized statements, not yet verified against the original as-filed annual reports, restatements or corporate-action share lineage.',
      'Per-share values use current fixed entry share count, not historical weighted shares; that matches the pre-registered annualCash definition, not a claim of historical per-share restatement.',
      'Treasury shares are null/absent and were not deducted; preferred shares are excluded from SHARE_CAPITAL.',
      'HK issuer share counts are mapped from the dual-listed A-share peer and need filing-level cross-check.',
      'This file is not yet installed into public/data snapshot and no outcome has been read or scored.'
    ],
    summary: {
      candidateSignalsWithComplete2016to2025Cash: completeSignals.length,
      symbolRows: records.length,
      fiscalYearRows: records.reduce((sum, record) => sum + record.rows.length, 0),
      symbolsWithPerShareToQuoteFxNotOne: records.filter((record) => record.perShareToQuoteFx !== 1).length,
      excludedCandidateSignals: ledger.rows.filter((row) => row.candidateSignal && !completeSignals.includes(row.symbol)).map((row) => row.symbol),
      minimumResolvedSignalsGate: 7,
      maximumUnresolvedShareGate: 0.25,
      candidateSignals: ledger.summary.candidateSignals,
      requiredResolvedFor30SignalCohort: 23,
      candidateSignalsWithoutDerivedCashSeries: ledger.summary.candidateSignals - completeSignals.length,
      minimumMoreResolvedNeeded: Math.max(0, 23 - completeSignals.length),
    },
    symbols,
    records,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildCashPerShare()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(CASH_PER_SHARE_PATH) !== text) throw Error('per-share derived candidate is stale')
    console.log(JSON.stringify({ ok: true, summary: out.summary }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, CASH_PER_SHARE_PATH), text)
    console.log(JSON.stringify({ summary: out.summary, records: out.records.slice(0, 2) }, null, 2))
  }
}
