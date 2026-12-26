#!/usr/bin/env node
// Read-only share-capital evidence for the residual-income cash-flow gap.
// It records the latest-pit (NOTICE_DATE <= decisionAt) common share capital
// for the 13 A-listed candidate issuers and maps the 8 H-listed candidates to
// their same-issuer A-share listing via the frozen ledger issuerKey.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const SHARE_CAPITAL_EVIDENCE_PATH = 'scripts/research/v4-evidence/v4-residual-income-akshare-share-capital-2026-12-26.json'
export const SHARE_CAPITAL_COVERAGE_PATH = 'docs/evidence/v4-residual-income-share-capital-coverage-2026-12-26.json'
const LEDGER = 'scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json'
const DECISION_AT = '2026-12-25'
const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha = (text) => createHash('sha256').update(text).digest('hex')

export function buildShareCapitalCoverage () {
  const rawText = readText(SHARE_CAPITAL_EVIDENCE_PATH)
  const raw = JSON.parse(rawText)
  const ledger = readJson(LEDGER)
  const latest = {}
  for (const [symbol, entry] of Object.entries(raw.rows)) {
    const records = entry.records.filter((record) => record.SHARE_CAPITAL != null && String(record.NOTICE_DATE ?? '').slice(0, 10) <= DECISION_AT)
    records.sort((a, b) => String(b.REPORT_DATE).localeCompare(String(a.REPORT_DATE)))
    const record = records[0]
    if (!record || !(Number(record.SHARE_CAPITAL) > 0)) throw Error('No positive latest-pit share capital for ' + symbol)
    latest[symbol] = record
  }
  const aSymbols = Object.keys(latest)
  const candidates = ledger.rows.filter((row) => row.candidateSignal)
  const nonUs = candidates.filter((row) => !row.symbol.startsWith('NASDAQ:') && !row.symbol.startsWith('NYSE:'))
  const details = nonUs.map((row) => {
    const direct = latest[row.symbol]
    const peer = ledger.rows.find((other) => other.issuerKey === row.issuerKey && other.symbol !== row.symbol && latest[other.symbol])
    const sourceSymbol = direct ? row.symbol : peer?.symbol ?? null
    const record = sourceSymbol ? latest[sourceSymbol] : null
    return {
      symbol: row.symbol,
      issuerKey: row.issuerKey,
      shareCapitalSourceSymbol: sourceSymbol,
      mapping: direct ? 'same-A-share-listing' : sourceSymbol ? 'same-issuer-A/H-crossListing-peer' : 'missing',
      reportDate: record?.REPORT_DATE?.slice(0, 10) ?? null,
      noticeDate: record?.NOTICE_DATE?.slice(0, 10) ?? null,
      shareCapital: record?.SHARE_CAPITAL ?? null,
      preferredSharesSeparate: record?.PREFERRED_SHARES ?? null,
      treasuryShares: record?.TREASURY_SHARES ?? null,
    }
  }).sort((a, b) => a.symbol.localeCompare(b.symbol))
  const count = (pred) => details.filter(pred).length
  return {
    schemaVersion: 1,
    role: 'v4-residual-income-share-capital-coverage',
    generatedAt: '2026-12-26',
    decisionAt: DECISION_AT,
    source: { evidence: SHARE_CAPITAL_EVIDENCE_PATH, evidenceSha256: sha(rawText), fetchedAt: raw.fetchedAt, akshare: raw.akshare, records: aSymbols.length },
    definition: {
      shareCapital: 'Latest A-share balance-sheet SHARE_CAPITAL filed (NOTICE_DATE <= decisionAt), treated as common share count for the legal issuer. Preferred shares are separate and not added. TreasuryShares is null/absent in the fetched field and is not deducted.',
      hkMapping: 'Eight HK candidates are dual-listed with A-share peers in the frozen v4.crossListing groups; the A-listed peer share capital is the issuer-level count. This mapping still needs source-level cross-validation against each H-share filing.',
    },
    summary: {
      shareCapitalSymbols: aSymbols.length,
      nonUsCandidateSignals: details.length,
      covered: count((row) => row.shareCapital != null),
      missing: count((row) => row.shareCapital == null),
      directAShare: count((row) => row.mapping === 'same-A-share-listing'),
      mappedHkPeer: count((row) => row.mapping === 'same-issuer-A/H-crossListing-peer'),
      preferredSharesSeparateSymbols: aSymbols.filter((symbol) => latest[symbol].PREFERRED_SHARES != null).length,
      treasurySharesPresent: aSymbols.filter((symbol) => latest[symbol].TREASURY_SHARES != null).length,
      usCandidatesOutOfScope: candidates.filter((row) => row.symbol.startsWith('NASDAQ:') || row.symbol.startsWith('NYSE:')).length,
    },
    details,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildShareCapitalCoverage()
  const text = JSON.stringify(out, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (readText(SHARE_CAPITAL_COVERAGE_PATH) !== text) throw Error('share-capital coverage summary is stale')
    console.log(JSON.stringify({ ok: true, summary: out.summary }, null, 2))
  } else {
    writeFileSync(resolve(ROOT, SHARE_CAPITAL_COVERAGE_PATH), text)
    console.log(JSON.stringify({ summary: out.summary, missing: out.details.filter((row) => row.shareCapital == null) }, null, 2))
  }
}
