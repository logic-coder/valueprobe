import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { yearRow } from './pit-panel-2015.mjs'
import { loadFilingTimes } from './filing-availability.mjs'

const read = (path) => JSON.parse(path.endsWith('.gz') ? gunzipSync(readFileSync(path)).toString('utf8') : readFileSync(path, 'utf8'))
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const panelPath = 'scripts/research/v4-release-outcome-panel-2015.json'
const scorePath = 'public/research/v4-release-sample-outcome-score.json'
const panel = read(panelPath)
const score = read(scorePath)
const decisionAt = panel.decisionAt
const outcomeCutoff = panel.outcomeCutoff
const historyStart = 2011
const factsFiles = ['a', 'b', 'c', 'd'].map((part) => `scripts/research/v4-evidence/spdr-russell-1000-outcome-facts-2025-${part}.json.gz`)
const factsByCik = new Map()
for (const file of factsFiles) {
  for (const issuer of read(file)) factsByCik.set(String(issuer.cik), issuer)
}
const filingTimes = loadFilingTimes()
const unresolvedSignals = new Set(score.securities
  .filter((row) => row.symmetricBlend.signal && row.symmetricBlend.classification === 'insufficient-evidence')
  .map((row) => row.ticker))

let rowsChecked = 0
let unitUnreconciledFrozen = 0
let unitUnreconciledAvailableToCommon = 0
let recoveredRows = 0
let usableBaseFrozen = 0
let usableBaseAvailableToCommon = 0
const recoveredCompanies = new Set()
const recoveredDetail = []
const usableBaseFlips = []
const unresolvedSignalDetail = []

for (const company of panel.companies) {
  const raw = factsByCik.get(String(company.cik))
  if (!raw) throw new Error(`Missing outcome facts for ${company.ticker}`)
  const context = { asOf: decisionAt, cutoff: outcomeCutoff, exchange: company.exchange, filingTimes }
  const historyFrozen = []
  const historyAvailableToCommon = []
  for (let fy = historyStart; fy <= 2015; fy += 1) {
    const frozenRow = yearRow(raw, company.cik, company.ticker, fy, { visibleOnly: true, requireDiluted: false }, null, context)
    const commonRow = yearRow(raw, company.cik, company.ticker, fy, { visibleOnly: true, requireDiluted: false, epsIncomeBasis: 'available-to-common' }, null, context)
    if (!frozenRow) continue
    rowsChecked += 1
    historyFrozen.push(frozenRow)
    historyAvailableToCommon.push(commonRow)
    const frozenUnit = (frozenRow.unitReasons ?? []).includes('V4_RESEARCH_UNIT_UNRECONCILED')
    const commonUnit = (commonRow.unitReasons ?? []).includes('V4_RESEARCH_UNIT_UNRECONCILED')
    if (frozenUnit) unitUnreconciledFrozen += 1
    if (commonUnit) unitUnreconciledAvailableToCommon += 1
    if (frozenUnit && !commonUnit) {
      recoveredRows += 1
      recoveredCompanies.add(company.ticker)
      recoveredDetail.push({ ticker: company.ticker, fy, frozen: { eps: frozenRow.eps, shares: frozenRow.shares },
        availableToCommon: { eps: commonRow.eps, shares: commonRow.shares } })
    }
  }
  const usable = (history) => history.length >= 3 && history.slice(-3).every((row) => Number.isFinite(row.eps) && row.eps > 0)
  const frozenUsable = usable(historyFrozen)
  const commonUsable = usable(historyAvailableToCommon)
  if (frozenUsable) usableBaseFrozen += 1
  if (commonUsable) usableBaseAvailableToCommon += 1
  if (!frozenUsable && commonUsable) usableBaseFlips.push(company.ticker)
  if (unresolvedSignals.has(company.ticker)) {
    unresolvedSignalDetail.push({ ticker: company.ticker, frozenUsable, commonUsable,
      frozenUnitReasons: [...new Set(historyFrozen.flatMap((row) => row.unitReasons ?? []))],
      availableToCommonUnitReasons: [...new Set(historyAvailableToCommon.flatMap((row) => row.unitReasons ?? []))] })
  }
}

console.log(JSON.stringify({
  role: 'eps-income-basis-audit',
  decisionAt,
  inputs: { panel: panelPath, panelSha256: sha256(panelPath), score: scorePath, scoreSha256: sha256(scorePath), factsFiles },
  results: {
    companies: panel.companies.length,
    historyRowsChecked: rowsChecked,
    unitUnreconciledRows: { frozenBasis: unitUnreconciledFrozen, availableToCommonBasis: unitUnreconciledAvailableToCommon },
    recoveredRows,
    recoveredCompanies: recoveredCompanies.size,
    usableBaseCompanies: { frozenBasis: usableBaseFrozen, availableToCommonBasis: usableBaseAvailableToCommon },
    usableBaseFlipCompanies: usableBaseFlips.sort(),
  },
  unresolvedSignals: unresolvedSignalDetail
}, null, 2))
