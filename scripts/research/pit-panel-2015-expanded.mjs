import { readFileSync, writeFileSync } from 'node:fs'
import { buildPitPanel2015 } from './pit-panel-2015.mjs'

const dia = JSON.parse(readFileSync('scripts/research/dia-2015.json', 'utf8'))
const additional = {
  UNP: 100885,
  FDX: 1048911,
  CSN: 1058290,
  V: 1403161,
  ACN: 1467373,
  GD: 40533,
  ADP: 8670,
  UPS: 1090727,
  LMT: 936468,
  T: 732717,
}
const report = buildPitPanel2015({
  roster: { ...dia, ...additional },
  extraNasdaq: ['V', 'ACN', 'CSN'],
  extraChangedClaims: ['HON', 'RTN', 'EMC', 'BRCM', 'EBAY', 'HPQ', 'DHR'],
  source: 'scripts/research/pit-panel-2015-expanded.json',
})
report.methodology += ' The expanded roster supplements DIA with cached sector-holdout issuers; corporate-action names and names without ten complete outcomes remain excluded.'
const body = JSON.stringify(report, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (readFileSync('scripts/research/pit-panel-2015-expanded.json', 'utf8') !== body) throw Error('Expanded PIT panel differs from committed artifact')
} else writeFileSync('scripts/research/pit-panel-2015-expanded.json', body)
const counts = {}
for (const company of report.companies) counts[company.status] = (counts[company.status] || 0) + 1
console.log(JSON.stringify({ counts, added: Object.keys(additional).map((ticker) => {
  const company = report.companies.find((row) => row.ticker === ticker)
  return { ticker, status: company.status, reasons: company.reasons }
}) }, null, 2))
