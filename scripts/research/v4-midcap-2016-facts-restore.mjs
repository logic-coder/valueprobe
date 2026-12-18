import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'

const CUTOFF = '2017-01-19'
const root = new URL('.', import.meta.url)
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const leads = read('./v4-evidence/midcap-400-quote-evidence-2016.json')
const ciks = [...new Set(leads.securities.map((row) => Number(row.cik)).filter(Boolean))].sort((a, b) => a - b)
const checkpointUrl = new URL('./v4-evidence/midcap-400-companyfacts-asof-2016.partial.json.gz', import.meta.url)
const outputUrl = new URL('./v4-evidence/midcap-400-companyfacts-asof-2016.json.gz', import.meta.url)
let state = { issuers: {}, errors: [], fetchedAt: new Date().toISOString() }
if (existsSync(checkpointUrl)) state = JSON.parse(gunzipSync(readFileSync(checkpointUrl)))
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
    const tmp = new URL(checkpointUrl.href + '.tmp')
    writeFileSync(tmp, gzipSync(JSON.stringify(state)))
    renameSync(tmp, checkpointUrl)
    console.log('checkpoint', Object.keys(state.issuers).length, 'errors', state.errors.length)
  }
  await new Promise((resolve) => setTimeout(resolve, 120))
}
const issuers = Object.values(state.issuers).sort((a, b) => a.cik - b.cik)
const report = { schemaVersion: 1, role: 'entry-company-facts-before-valuation-and-share-unit-audit', revision: 'midcap-400-2016-restored-2026-12-18', decisionAt: '2017-01-19', filingCutoff: CUTOFF, restoration: { reason: 'restore MidCap facts for the pre-registered 2017-01-19 temporal replication', sourceApi: 'https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json', cutoff: CUTOFF, filtered: 'only us-gaap/dei rows with filed < 2017-01-19' }, issuers, errors: state.errors, fetchedAt: state.fetchedAt }
writeFileSync(outputUrl, gzipSync(JSON.stringify(report)))
console.log('DONE', issuers.length, 'of', ciks.length, 'errors', state.errors.length)
