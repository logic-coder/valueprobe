import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseDailySource, selectDecisionDailyClose } from './fetch-v4-decision-market-inputs.mjs'

const readEvidence = (name) => JSON.parse(readFileSync(new URL(`./v4-evidence/${name}.json`, import.meta.url), 'utf8'))
const digest = (value) => createHash('sha256').update(value).digest('hex')
const registration = JSON.parse(readFileSync(new URL('./v4-continuation-preregistration-2015.json', import.meta.url), 'utf8'))
const lineage = readEvidence('select-sector-security-lineage-2015')
const inventory = readEvidence('select-sector-fsds-intake-2015')
assert.equal(lineage.role, 'historical-security-identities')
assert.equal(lineage.decisionAt, registration.universe.decisionAt)
assert.equal(lineage.decisionAt, inventory.decisionAt)
const end = new Date(Date.parse(lineage.decisionAt) + 7 * 86400000).toISOString().slice(0, 10)
const source = 'https://stock.finance.sina.com.cn/usstock/api/jsonp.php/var/US_MinKService.getDailyK/US_MinKService.getDailyK?symbol='
const cache = resolve('tmp-sec-fsds/security-quotes-2015')
const seen = new Set()
const audits = new Map(lineage.priceUnitAudits.map((entry) => [entry.ticker, entry]))
assert.equal(audits.size, lineage.priceUnitAudits.length)
const securities = lineage.securities.map((entry) => {
  assert.match(entry.ticker, /^[A-Z]{1,6}$/)
  assert.ok(!seen.has(entry.ticker))
  seen.add(entry.ticker)
  assert.ok(['NYSE', 'NASDAQ'].includes(entry.exchange))
  assert.ok(['ordinary-common', 'class-p-common'].includes(entry.shareClass))
  assert.ok([entry.filing, entry.symbolSource].every((url) => new URL(url).hostname === 'www.sec.gov'))
  assert.ok(entry.filing.includes(`/data/${entry.cik}/`))
  assert.ok(inventory.rows.some((row) => row.securityName === entry.name
    && row.matches.length === 1 && row.matches[0].cik === entry.cik))
  const url = source + entry.ticker
  const path = resolve(cache, entry.ticker + '.jsonp')
  if (!existsSync(path)) return { ...entry, url, status: 'source-response-missing', quoteLead: null }
  const bytes = readFileSync(path)
  const receipt = { payloadSha256: digest(bytes), payloadBytes: bytes.length, priceField: 'c' }
  let daily
  try {
    daily = parseDailySource(bytes)
  } catch {
    return { ...entry, url, receipt, status: 'invalid-source-response', quoteLead: null }
  }
  const rows = daily.filter(({ d }) => d >= lineage.decisionAt && d <= end)
  const selected = selectDecisionDailyClose(rows.map(({ d, c }) => ({ asOf: d, price: c })), {
    decisionAt: lineage.decisionAt, selectionMode: 'on-or-after-effective',
  }).selected
  const bar = rows.find(({ d }) => d === selected?.asOf)
  const validClose = bar && bar.o >= bar.l && bar.o <= bar.h && bar.c >= bar.l && bar.c <= bar.h
  const audit = audits.get(entry.ticker)
  if (audit) {
    assert.ok(audit.lowUSD > 0 && audit.highUSD >= audit.lowUSD)
    assert.ok([audit.source, audit.corporateActionSource].every((url) => new URL(url).hostname === 'www.sec.gov'))
  }
  const basisConflict = validClose && audit && bar.d >= audit.start && bar.d <= audit.end
    && (bar.c < audit.lowUSD || bar.c > audit.highUSD)
  return { ...entry, url, receipt, sourceDateRange: [daily[0]?.d ?? null, daily.at(-1)?.d ?? null],
    status: basisConflict ? 'price-unit-conflict' : validClose ? 'provider-close-awaiting-claim-review'
      : bar ? 'inconsistent-session-bar' : 'entry-window-empty',
    quoteLead: validClose && !basisConflict ? { asOf: bar.d, price: bar.c, currency: 'USD' } : null,
    ...(audit ? { priceUnitAudit: audit } : {}),
    entryWindow: rows,
  }
})
const report = {
  schemaVersion: 1, role: 'historical-security-and-quote-intake', decisionAt: lineage.decisionAt,
  source: 'sina-usstock-daily', securities,
  counts: { verifiedHistoricalSecurities: securities.length, withProviderClose: securities.filter((row) => row.quoteLead).length },
  scoredIssuers: 0,
}
const out = new URL('./v4-evidence/select-sector-security-quotes-2015.json', import.meta.url)
const body = JSON.stringify(report, null, 2) + '\n'
if (process.argv.includes('--check')) assert.equal(readFileSync(out, 'utf8'), body)
else writeFileSync(out, body)
console.log(JSON.stringify({ ...report.counts, quotes: securities.map(({ ticker, status, quoteLead }) => ({ ticker, status, quoteLead })) }, null, 2))
