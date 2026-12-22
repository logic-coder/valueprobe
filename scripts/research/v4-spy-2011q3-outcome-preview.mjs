import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { buildTenYearOutcome, classifyTenYearCash } from './v4-ten-year-safety-margin.mjs'
import { policyDiscountRate } from '../../src/lib/policy.js'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const p = read('scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json')
const f = JSON.parse(gunzipSync(fs.readFileSync('scripts/research/v4-evidence/spy-500-outcomefacts-2011q3.json.gz')))
const pre = JSON.parse(gunzipSync(fs.readFileSync('scripts/research/v4-evidence/spy-500-companyfacts-asof-2011q3.json.gz')))
const fb = new Map(f.issuers.map((x) => [Number(x.cik), x])); const pb = new Map(pre.issuers.map((x) => [Number(x.cik), x]))
const es = (cik) => { const grab = (t) => { const a = t?.units?.shares || []; a.sort((x, y) => y.end.localeCompare(x.end) || y.filed.localeCompare(x.filed)); return a.find((x) => x.filed < '2011-11-29' && x.end < '2011-11-29')?.val ?? null }; const g = pb.get(cik)?.facts || {}; return grab(g.dei?.EntityCommonStockSharesOutstanding) ?? grab(g['us-gaap']?.CommonStockSharesOutstanding) ?? grab(g['us-gaap']?.WeightedAverageNumberOfSharesOutstandingBasic) }
const OCF_TAGS = ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations']
const CAPEX_TAGS = ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsToAcquireOtherPropertyPlantAndEquipment', 'PaymentsToAcquireOtherProductiveAssets']
const best = (iss, tags) => { const by = {}; for (const tag of tags) { for (const r of (iss.facts['us-gaap']?.[tag]?.units?.USD || []).filter((r) => r.form === '10-K' && r.start && r.end > '2011-11-29' && r.filed >= '2011-11-29').sort((a, b) => a.filed.localeCompare(b.filed))) { const y = r.end; if (!(y in by)) by[y] = r } } return by }
const est = p.rows.filter((r) => r.v3?.status === 'ok')
let resolved = 0; const cls = {}; const reasons = {}; const rows = []
for (const r of est) {
  const cik = Number(r.cik), iss = fb.get(cik), shares = es(cik); let outcome = null
  if (iss && shares) {
    const o = best(iss, OCF_TAGS); const c = best(iss, CAPEX_TAGS)
    const obs = Object.keys(o).sort().filter((y) => c[y]).map((y) => ({ periodStart: o[y].start, periodEnd: o[y].end, availableAt: o[y].filed, ocf: o[y].val, capex: c[y].val }))
    const discount = r.v4?.discountRate ?? r.v3?.discountRate ?? policyDiscountRate(1.97)
    if (discount !== 10) throw Error('unexpected candidate discount ' + r.ticker + ' ' + discount)
    outcome = buildTenYearOutcome({ ticker: r.ticker, cik, decisionAt: '2011-11-29', entryAt: '2011-11-29', entryShares: shares, status: 'eligible', corporateActionAttribution: { status: 'resolved' } }, obs, discount, { requireFullDecade: true, decoupleEligibility: true })
  }
  if (outcome?.status === 'resolved') { resolved++; const k = outcome.terminalClassification ?? classifyTenYearCash(r.price, outcome.values); cls[k] = (cls[k] || 0) + 1; rows.push({ ticker: r.ticker, cik, classification: k, outcomeYears: outcome.outcomeYears, reasons: [], entryShares: shares, discountRatePct: outcome.discountRatePct, outcomeValues: outcome.values }) }
  else { const k = outcome?.reasons?.join(',') || 'no-facts-or-shares'; reasons[k] = (reasons[k] || 0) + 1; rows.push({ ticker: r.ticker, cik, classification: 'insufficient-evidence', outcomeYears: outcome?.outcomeYears ?? 0, reasons: outcome?.reasons || ['no-facts-or-shares'], entryShares: shares }) }
}
const out = { schemaVersion: 1, role: 'spy-500-2011q3-v4.4-outcome-classification', decisionAt: '2011-11-29', status: 'outcome-classification-after-entry-panel-frozen', estimated: est.length, resolved, unresolved: est.length - resolved, classification: cls, unresolvedReasons: reasons, rows, notes: ['Uses post-entry companyfacts fetched only after registration commit 45a62c4; first-filed annual 10-K OCF and capex, entry shares from pre-entry facts.', 'Entry panel and pre-registration were frozen before any outcome read; decisionAt=2011-11-29, discount per frozen v4.inputs.discountRate (all estimates 10).'] }
fs.writeFileSync('scripts/research/v4-evidence/spy-500-v4-outcome-preview-2011q3.json', JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ estimated: est.length, resolved, classification: cls, unresolvedReasons: reasons }, null, 2))