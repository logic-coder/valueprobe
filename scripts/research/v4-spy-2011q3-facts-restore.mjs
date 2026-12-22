import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'

// SPY annual report 2011-09-30: N-30D accepted 2011-11-28, first US session
// after acceptance is 2011-11-29. Keep only company facts filed before that date.
const CUTOFF = '2011-11-29'
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const leads = read('scripts/research/v4-evidence/spy-500-2011q3-quote-evidence-corrected.json')
const ciks = [...new Set(leads.securities.map((row) => Number(row.cik)).filter(Boolean))].sort((a, b) => a - b)
const checkpointPath = 'scripts/research/v4-evidence/spy-500-companyfacts-asof-2011q3.partial.json.gz'
const outputPath = 'scripts/research/v4-evidence/spy-500-companyfacts-asof-2011q3.json.gz'
let state = { issuers: {}, errors: [], fetchedAt: new Date().toISOString() }
if (existsSync(checkpointPath)) state = JSON.parse(gunzipSync(readFileSync(checkpointPath)))
let processed = 0
for (const cik of ciks) {
  if (state.issuers[cik]) continue
  const url = 'https://data.sec.gov/api/xbrl/companyfacts/CIK' + String(cik).padStart(10, '0') + '.json'
  let payload = null
  for (let attempt = 0; attempt < 4 && !payload; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'ValueProbeResearch research@example.com', Accept: 'application/json' } })
      if (response.ok) payload = await response.json()
      else if (response.status !== 429 && response.status !== 503) state.errors.push({ cik, status: response.status })
    } catch (error) { state.errors.push({ cik, error: String(error) }) }
    if (!payload) await new Promise((resolve) => setTimeout(resolve, 1000 + attempt * 1500))
  }
  if (!payload) continue
  const facts = {}
  for (const taxonomy of ['us-gaap', 'dei']) {
    const source = payload.facts?.[taxonomy] ?? {}
    const out = {}
    for (const [tag, body] of Object.entries(source)) {
      const units = {}
      for (const [unit, rows] of Object.entries(body.units ?? {})) {
        const filtered = rows.filter((row) => row.filed && row.filed < CUTOFF)
        if (filtered.length) units[unit] = filtered
      }
      if (Object.keys(units).length) out[tag] = { units }
    }
    facts[taxonomy] = out
  }
  state.issuers[cik] = { cik, entityName: payload.entityName ?? null, facts }
  processed += 1
  if (processed % 10 === 0) {
    writeFileSync(checkpointPath + '.tmp', gzipSync(JSON.stringify(state)))
    renameSync(checkpointPath + '.tmp', checkpointPath)
    console.log('checkpoint', Object.keys(state.issuers).length, 'errors', state.errors.length)
  }
  await new Promise((resolve) => setTimeout(resolve, 120))
}
const issuers = Object.values(state.issuers).sort((a, b) => a.cik - b.cik)
const report = {
  schemaVersion: 1,
  role: 'spy-2011q3-entry-companyfacts-before-valuation-and-share-unit-audit',
  decisionAt: CUTOFF,
  filingCutoff: CUTOFF,
  restoration: { reason: 'entry-time SEC company facts for the SPY 2011-09-30 annual-report cohort', sourceApi: 'https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json', cutoff: CUTOFF, filtered: 'only us-gaap/dei rows with filed < 2011-11-29' },
  issuers,
  errors: state.errors,
  fetchedAt: state.fetchedAt,
}
writeFileSync(outputPath + '.tmp', gzipSync(JSON.stringify(report)))
renameSync(outputPath + '.tmp', outputPath)
console.log('DONE', issuers.length, 'of', ciks.length, 'errors', state.errors.length)
