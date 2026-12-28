#!/usr/bin/env node
// Fetch the FY2025 raw SEC companyfacts used by the bank source audit.
// Raw files stay untracked; the committed snapshot stores their hashes and
// the exact FY2025 10-K fact subset needed to reproduce the audit.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const LEDGER = 'scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json'
const TICKER_MAP = 'scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json'
const args = process.argv.slice(2)
const outIndex = args.indexOf('--out-dir')
const outDir = resolve(ROOT, outIndex >= 0 ? args[outIndex + 1] : 'tmp-bank-outcome-audit', 'companyfacts')
const force = args.includes('--force')
const headers = { 'User-Agent': 'ValueProbe research (logic159@163.com)' }
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const ledger = JSON.parse(readFileSync(resolve(ROOT, LEDGER), 'utf8'))
const tickers = JSON.parse(readFileSync(resolve(ROOT, TICKER_MAP), 'utf8'))
const tickerRows = new Map(tickers.data.map((row) => [row[2], row]))
mkdirSync(outDir, { recursive: true })
let fetched = 0
let cached = 0
for (const issuer of ledger.issuers.filter((row) => /^(NYSE|NASDAQ):/.test(row.canonicalSymbol))) {
  const symbol = issuer.canonicalSymbol
  const ticker = symbol.split(':')[1]
  const tickerRow = tickerRows.get(ticker)
  if (!tickerRow) { console.log('ERR', symbol, 'missing CIK mapping'); process.exitCode = 1; continue }
  const cik = String(tickerRow[0]).padStart(10, '0')
  const file = resolve(outDir, 'CIK' + cik + '.json')
  if (!force && existsSync(file) && statSync(file).size > 1000) {
    JSON.parse(readFileSync(file, 'utf8'))
    console.log(JSON.stringify({ symbol, cik: Number(cik), status: 'cached', bytes: statSync(file).size }))
    cached += 1
    continue
  }
  try {
    const url = 'https://data.sec.gov/api/xbrl/companyfacts/CIK' + cik + '.json'
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw Error('HTTP ' + response.status)
    const text = await response.text()
    if (text.length < 1000) throw Error('short response')
    const parsed = JSON.parse(text)
    if (!parsed.facts) throw Error('response has no facts')
    writeFileSync(file, text)
    console.log(JSON.stringify({ symbol, cik: Number(cik), status: 'fetched', bytes: Buffer.byteLength(text) }))
    fetched += 1
    await sleep(150)
  } catch (error) {
    console.log(JSON.stringify({ symbol, cik: Number(cik), status: 'error', message: error.message }))
    process.exitCode = 1
  }
}
console.log(JSON.stringify({ fetched, cached, outDir }))
