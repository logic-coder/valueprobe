import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { policyDelivery } from '../../scripts/lib/policy-delivery.mjs'
import { POLICY_VERSION } from '../../src/lib/policy'
import { KNOWN_FACT_ISSUES } from '../../src/config/knownFactIssues.js'

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const oldEntry = readJson('scripts/research/baseline-2026-12-29/files/public/data/intrinsic/v4.json').entries['NASDAQ:BPOP']

afterEach(() => vi.unstubAllGlobals())

it('withholds the detail and summary in the release delivery', () => {
  let handler
  policyDelivery().configureServer({ config: { base: '/' }, middlewares: { use: (callback) => { handler = callback } } })
  const request = (path) => {
    let body
    handler({ url: '/data/valuation/' + path }, { setHeader: () => {}, end: (value) => { body = JSON.parse(value) } })
    return body
  }
  const { release } = request('meta.json')
  const { entries } = request(release + '/summary.json')
  const { entry } = request(release + '/NASDAQ-BPOP.json')
  const issue = KNOWN_FACT_ISSUES['NASDAQ:BPOP']
  expect(entries['NASDAQ:BPOP']).toMatchObject({
    status: 'refused', value: null, marginOfSafety: null, scenarioMarginOfSafety: null,
    comparisonEligible: false, pe: null, pb: null,
    withheld: { issueId: issue.id, messageKey: 'withheld_route_bank' },
    inputs: { currency: 'USD', pointEstimateAllowed: false, comparability: 'withheld' },
  })
  expect(entries['NASDAQ:BPOP'].reasons).toContain('KNOWN_FACT_ISSUE_WITHHELD')
  expect(entry).toMatchObject({
    status: 'refused', value: null, band: null, cash: null, marginOfSafety: null,
    pe: null, pb: null, withheld: { issueId: issue.id },
  })
  expect(entry.extendedBand).toBeUndefined()
  expect(entry.scenarioMarginOfSafety).toBeUndefined()
  expect(entry.inputs).toMatchObject({ model: 'withheld', currency: 'USD', pointEstimateAllowed: false })
  for (const key of ['eps', 'base', 'growth', 'discountRate', 'tangibleBook', 'valuationPath']) expect(entry.inputs[key]).toBeUndefined()
})

it('gates an older release body when a newer client reads it', async () => {
  vi.resetModules()
  const json = (body) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
  const release = 'a'.repeat(20)
  const symbol = 'NASDAQ:BPOP'
  const meta = { schema: 1, release, policyVersion: POLICY_VERSION, generatedAt: '2026-12-29', universe: { declared: 1 }, coverage: { valued: 1 }, symbols: [symbol] }
  const summary = { release, entries: { [symbol]: { name: oldEntry.name, status: 'ok', value: oldEntry.value, price: oldEntry.price, priceDate: oldEntry.priceDate, marginOfSafety: oldEntry.marginOfSafety, inputs: { currency: 'USD', pointEstimateAllowed: true }, reasons: [] } } }
  const detail = { release, entry: { ...oldEntry } }
  const requests = vi.fn(async (url) => {
    if (url.endsWith('/meta.json')) return json(meta)
    if (url.endsWith('/summary.json')) return json(summary)
    return json(detail)
  })
  vi.stubGlobal('fetch', requests)
  const { getPolicyEntry, getPolicySummary } = await import('../../src/api/policy')
  const got = await getPolicyEntry(symbol)
  expect(got.entry.status).toBe('refused')
  expect(got.entry.value).toBeNull()
  expect(got.entry.band).toBeNull()
  expect(got.entry.marginOfSafety).toBeNull()
  expect(got.entry.inputs.model).toBe('withheld')
  expect(got.entry.inputs.eps).toBeUndefined()
  expect(got.entry.withheld.issueId).toBe(KNOWN_FACT_ISSUES[symbol].id)
  const rows = await getPolicySummary()
  expect(rows[symbol].status).toBe('refused')
  expect(rows[symbol].value).toBeNull()
  expect(rows[symbol].withheld.issueId).toBe(KNOWN_FACT_ISSUES[symbol].id)
})
