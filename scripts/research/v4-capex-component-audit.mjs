import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { yearRow } from './pit-panel-2015.mjs'
import { loadFilingTimes } from './filing-availability.mjs'

const read = (path) => JSON.parse(path.endsWith('.gz') ? gunzipSync(readFileSync(path)).toString('utf8') : readFileSync(path, 'utf8'))
const panel = read('scripts/research/v4-release-outcome-panel-2015.json')
const facts = new Map()
for (const part of ['a', 'b', 'c', 'd']) {
  for (const issuer of read(`scripts/research/v4-evidence/spdr-russell-1000-outcome-facts-2025-${part}.json.gz`)) {
    facts.set(String(issuer.cik), issuer)
  }
}
const filingTimes = loadFilingTimes()
const unresolvedSignals = new Set(['GWR', 'AFSI', 'GPK', 'CFX', 'WRK', 'ATVI', 'TTC', 'CFG', 'HCA', 'GPOR'])
const recovered = []
const recoveredCompanies = new Set()

for (const company of panel.companies) {
  const raw = facts.get(String(company.cik))
  if (!raw) continue
  const context = { asOf: panel.decisionAt, cutoff: panel.outcomeCutoff, exchange: company.exchange, filingTimes }
  const previous = new Map(company.observations.map((row) => [row.fy, row]))
  for (let fy = 2016; fy <= 2025; fy += 1) {
    const before = previous.get(fy)
    if (!before) continue
    const row = yearRow(raw, company.cik, company.ticker, fy, {
      visibleOnly: false, outcomeVersion: 'first-as-filed', requireDiluted: false,
      epsIncomeBasis: 'available-to-common', capexComponents: true,
    }, null, context)
    if (before.capex == null && row?.capex != null) {
      recoveredCompanies.add(company.ticker)
      recovered.push({ ticker: company.ticker, fy, capex: row.capex, unresolvedSignal: unresolvedSignals.has(company.ticker) })
    }
  }
}

console.log(JSON.stringify({
  role: 'capex-component-recovery-audit',
  options: { epsIncomeBasis: 'available-to-common', capexComponents: true },
  companiesWithRecoveredCapex: recoveredCompanies.size,
  recoveredRows: recovered.length,
  recoveredSignals: [...new Set(recovered.filter((row) => row.unresolvedSignal).map((row) => row.ticker))].sort(),
  recoveredDetailForSignals: recovered.filter((row) => row.unresolvedSignal),
  recoveredTickers: [...recoveredCompanies].sort(),
}, null, 2))