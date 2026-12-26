#!/usr/bin/env node
// Read-only coverage audit for the akshare cash-flow source fetch. It does NOT
// update snapshots, eligibility, policy, ledger, or outcome definitions.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const CASH_SOURCE_EVIDENCE_PATH = 'scripts/research/v4-evidence/v4-residual-income-akshare-cashflows-2026-12-26.json'
export const CASH_SOURCE_COVERAGE_PATH = 'docs/evidence/v4-residual-income-cash-source-coverage-2026-12-26.json'
const LEDGER = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
const WINDOW = Array.from({ length: 10 }, (_, index) => String(2016 + index))
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')

function coveredYears (raw) {
  const years = new Set()
  if (raw.kind === 'a-share') {
    for (const record of raw.records) {
      const year = String(record.REPORT_DATE ?? '').slice(0, 4)
      if (record.NETCASH_OPERATE != null && record.CONSTRUCT_LONG_ASSET != null) years.add(year)
    }
  } else if (raw.kind === 'hk') {
    const byYear = new Map()
    for (const record of raw.records) {
      const year = String(record.REPORT_DATE ?? '').slice(0, 4)
      if (!byYear.has(year)) byYear.set(year, {})
      byYear.get(year)[record.STD_ITEM_NAME] = record.AMOUNT
    }
    for (const [year, items] of byYear) if (items['经营业务现金净额'] != null && items['购建固定资产'] != null) years.add(year)
  }
  return years
}

export function buildCashSourceCoverage () {
  const rawText = readText(CASH_SOURCE_EVIDENCE_PATH)
  const evidence = JSON.parse(rawText)
  const ledger = readJson(LEDGER)
  const ledgerBySymbol = new Map(ledger.rows.map((row) => [row.symbol, row]))
  const details = Object.entries(evidence.rows).map(([symbol, raw]) => {
    const years = [...coveredYears(raw)].sort()
    const missing = WINDOW.filter((year) => !years.includes(year))
    return {
      symbol,
      kind: raw.kind,
      candidateSignal: ledgerBySymbol.get(symbol)?.candidateSignal === true,
      complete2016to2025: missing.length === 0,
      missingYears: missing,
      recordCount: raw.records.length,
    }
  }).sort((a, b) => a.symbol.localeCompare(b.symbol))
  const count = (rows, predicate) => rows.filter(predicate).length
  const summary = {
    nonUsRowsFetched: details.length,
    fetchErrors: Object.values(evidence.errors ?? {}).length,
    complete2016to2025: count(details, (row) => row.complete2016to2025),
    incomplete2016to2025: count(details, (row) => !row.complete2016to2025),
    candidateSignals: count(details, (row) => row.candidateSignal),
    candidateSignalsComplete2016to2025: count(details, (row) => row.candidateSignal && row.complete2016to2025),
    candidateSignalsIncomplete2016to2025: count(details, (row) => row.candidateSignal && !row.complete2016to2025),
  }
  const byExchange = {}
  for (const exchange of ['HKSE', 'SHSE', 'SZSE']) {
    const subset = details.filter((row) => row.symbol.startsWith(exchange + ':'))
    byExchange[exchange] = {
      rows: subset.length,
      complete: count(subset, (row) => row.complete2016to2025),
      candidateSignals: count(subset, (row) => row.candidateSignal),
      candidateSignalsComplete: count(subset, (row) => row.candidateSignal && row.complete2016to2025),
    }
  }
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-cash-source-coverage',
    generatedAt: '2026-12-26',
    window: { from: WINDOW[0], to: WINDOW.at(-1), purpose: 'Source-depth audit only; this is not an outcome window and no outcome was read.' },
    source: {
      evidence: CASH_SOURCE_EVIDENCE_PATH,
      evidenceSha256: sha(rawText),
      akshare: evidence.akshare,
      fetchedAt: evidence.fetchedAt,
      fieldMappings: {
        aShare: 'REPORT_TYPE=年报; NETCASH_OPERATE and CONSTRUCT_LONG_ASSET, both non-null by year',
        hk: 'annual STD_ITEM_NAME 经营业务现金净额 and 购建固定资产, both non-null by year; raw capex sign retained',
      },
      caveat: 'Raw provider-normalized statement amounts, not yet adjusted for shares, currency, as-filed revisions, fiscal-calendar alignment or corporate actions. No snapshot write yet.',
    },
    summary,
    byExchange,
    details,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildCashSourceCoverage()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(CASH_SOURCE_COVERAGE_PATH) !== text) throw Error('cash-source coverage summary is stale')
    console.log(JSON.stringify({ ok: true, summary: out.summary, byExchange: out.byExchange }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, CASH_SOURCE_COVERAGE_PATH), text)
    console.log(JSON.stringify({ summary: out.summary, byExchange: out.byExchange, incomplete: out.details.filter((row) => !row.complete2016to2025) }, null, 2))
  }
}
