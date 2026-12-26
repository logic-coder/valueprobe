#!/usr/bin/env node
// Read-only cash-flow/data-lineage gap ledger for the global residual-income
// prospective registration. It does not change any policy, data or outcome.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const CASH_GAP_LEDGER_PATH = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
export const CASH_GAP_OUT = 'docs/evidence/v4-residual-income-cash-gap-2026-12-26.json'
const FIELDS = ['operating_cash_flow_per_share', 'capex_per_share', 'free_cash_flow_per_share', 'dividends_per_share', 'book_value_per_share']
const readText = (p) => readFileSync(resolve(ROOT, p), 'utf8')
const readJson = (p) => JSON.parse(readText(p))

export function buildCashGapLedger () {
  const ledger = readJson(CASH_GAP_LEDGER_PATH)
  const rows = ledger.rows.map((row) => {
    const snapshot = readJson('public/data/' + row.symbol.replace(':', '-') + '.json')
    const annual = (snapshot.financials?.annual ?? []).filter((item) => item?.date)
    const flags = Object.fromEntries(FIELDS.map((field) => ['has' + field.split('_').map((part) => part[0].toUpperCase() + part.slice(1)).join(''), annual.some((item) => Number.isFinite(item[field]))]))
    return {
      symbol: row.symbol,
      exchange: row.symbol.split(':')[0],
      candidateSignal: row.candidateSignal === true,
      ...flags,
      fcfYears: annual.filter((item) => Number.isFinite(item.free_cash_flow_per_share)).length,
      annualYears: annual.length,
    }
  })
  const summarize = (subset) => ({
    rows: subset.length,
    candidateSignals: subset.filter((row) => row.candidateSignal).length,
    hasOcf: subset.filter((row) => row.hasOperatingCashFlowPerShare).length,
    hasCapexPerShare: subset.filter((row) => row.hasCapexPerShare).length,
    hasFreeCashFlowPerShare: subset.filter((row) => row.hasFreeCashFlowPerShare).length,
    hasDividendsPerShare: subset.filter((row) => row.hasDividendsPerShare).length,
    hasBookValuePerShare: subset.filter((row) => row.hasBookValuePerShare).length,
    candidateSignalsWithOcf: subset.filter((row) => row.candidateSignal && row.hasOperatingCashFlowPerShare).length,
    candidateSignalsWithCapex: subset.filter((row) => row.candidateSignal && row.hasCapexPerShare).length,
    candidateSignalsWithFcf: subset.filter((row) => row.candidateSignal && row.hasFreeCashFlowPerShare).length,
    candidateSignalsWithBook: subset.filter((row) => row.candidateSignal && row.hasBookValuePerShare).length,
  })
  const byExchange = Object.fromEntries([...new Set(rows.map((row) => row.exchange))].sort().map((exchange) => [exchange, summarize(rows.filter((row) => row.exchange === exchange))]))
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-cash-gap-ledger',
    generatedAt: '2026-12-26',
    sources: {
      ledger: CASH_GAP_LEDGER_PATH,
      ledgerSha256: createHash('sha256').update(readText(CASH_GAP_LEDGER_PATH)).digest('hex'),
      snapshotCount: rows.length,
    },
    fieldsChecked: FIELDS,
    summary: summarize(rows),
    candidateSignalSummary: summarize(rows.filter((row) => row.candidateSignal)),
    byExchange,
    rows,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildCashGapLedger()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(CASH_GAP_OUT) !== text) throw Error('cash-gap ledger is stale; rerun without --check')
    console.log(JSON.stringify({ ok: true, summary: out.summary, candidateSignalSummary: out.candidateSignalSummary, byExchange: out.byExchange }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, CASH_GAP_OUT), text)
    console.log(JSON.stringify({ summary: out.summary, candidateSignalSummary: out.candidateSignalSummary, byExchange: out.byExchange }, null, 2))
  }
}
