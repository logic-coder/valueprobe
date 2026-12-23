import { afterEach, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { policyDelivery } from '../../scripts/lib/policy-delivery.mjs'
import { buildSignalPolicy, pauseSignalPolicy, signalArtifactText } from '../../scripts/signal-policy.mjs'
import { POLICY_VERSION } from '../../src/lib/policy'

const previous = '1'.repeat(20)
const current = '2'.repeat(20)
const symbol = 'NASDAQ:AAPL'
const metadata = (release, policyVersion = POLICY_VERSION) => ({ schema: 1, release, policyVersion, generatedAt: '2026-11-20',
  universe: {}, coverage: {}, symbols: [symbol] })

afterEach(() => vi.unstubAllGlobals())

it('suppresses default margins for scenario and non-comparable values in both delivery views', () => {
  const raw = JSON.parse(readFileSync(`public/data/intrinsic/${POLICY_VERSION}.json`, 'utf8'))
  let handler
  policyDelivery().configureServer({ config: { base: '/' }, middlewares: { use: (callback) => { handler = callback } } })
  const request = (path) => {
    let body
    handler({ url: '/data/valuation/' + path }, { setHeader: () => {}, end: (value) => { body = JSON.parse(value) } })
    return body
  }
  const { release } = request('meta.json')
  const { entries } = request(release + '/summary.json')
  const rows = Object.values(raw.entries).filter(entry => entry.status === 'ok')
  for (const allowed of [true, false]) {
    const original = rows.find(entry => entry.inputs.pointEstimateAllowed === allowed &&
      (allowed ? Number.isFinite(entry.marginOfSafety) : entry.marginOfSafety === null))
    const { entry } = request(release + '/' + original.symbol.replace(':', '-') + '.json')
    const expected = { value: original.value, marginOfSafety: allowed ? original.marginOfSafety : null, inputs: { pointEstimateAllowed: allowed } }
    expect(entries[original.symbol]).toMatchObject(expected)
    expect(entry).toMatchObject(expected)
  }
})

it('revalidates removed release metadata once and loads matching details and summary', async () => {
  vi.resetModules()
  const json = body => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
  const requests = vi.fn(async (url) => {
    if (url.endsWith('/meta.json')) return json(metadata(requests.mock.calls.length === 1 ? previous : current))
    if (url.includes(previous)) return new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } })
    if (url.endsWith('summary.json')) return json({ release: current, entries: { [symbol]: { value: 179.75 } } })
    return json({ release: current, entry: { symbol, value: 179.75 } })
  })
  vi.stubGlobal('fetch', requests)
  const { getPolicyEntry, getPolicySummary } = await import('../../src/api/policy')
  const [detail, summary] = await Promise.all([getPolicyEntry(symbol), getPolicySummary()])
  expect(detail.meta.release).toBe(current)
  expect(detail.entry.value).toBe(summary[symbol].value)
  expect(requests.mock.calls.filter(([url]) => url.endsWith('/meta.json'))).toHaveLength(2)
  expect(requests.mock.calls[0][1]).toEqual({ cache: 'no-cache' })
})

it('announces a policy mismatch without reloading underneath the reader', async () => {
  vi.resetModules()
  const reload = vi.fn()
  const dispatchEvent = vi.fn()
  vi.stubGlobal('window', { location: { reload }, dispatchEvent })
  vi.stubGlobal('CustomEvent', class CustomEvent { constructor (type, options) { this.type = type; this.detail = options?.detail } })
  const requests = vi.fn(async url => {
    if (url.endsWith('/meta.json')) {
      const body = requests.mock.calls.length === 1 ? metadata(previous) : metadata(current, 'next-policy')
      return new Response(JSON.stringify(body))
    }
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', requests)
  const { getPolicyEntry, getPolicySummary } = await import('../../src/api/policy')
  expect(await getPolicyEntry(symbol)).toBeNull()
  expect(await getPolicySummary()).toBeNull()
  // One announcement for the whole pair, never a reload: unsaved trials survive.
  expect(dispatchEvent).toHaveBeenCalledTimes(1)
  expect(dispatchEvent.mock.calls[0][0].type).toBe('fv:policy-mismatch')
  expect(dispatchEvent.mock.calls[0][0].detail).toMatchObject({ expected: POLICY_VERSION, actual: 'next-policy' })
  expect(reload).not.toHaveBeenCalled()
  expect(requests.mock.calls.some(([url]) => url.includes(current))).toBe(false)
})

it('suppresses unit_unverified margins even when the model allows a point estimate', () => {
  const raw = JSON.parse(readFileSync(`public/data/intrinsic/${POLICY_VERSION}.json`, 'utf8'))
  const entry = Object.values(raw.entries).find((item) => item.status === 'ok' &&
    item.inputs?.pointEstimateAllowed === true && item.comparisonStatus === 'unit_unverified')
  expect(entry).toBeTruthy()
  let handler
  policyDelivery().configureServer({ config: { base: '/' }, middlewares: { use: (callback) => { handler = callback } } })
  const request = (path) => {
    let body
    handler({ url: '/data/valuation/' + path }, { setHeader: () => {}, end: (value) => { body = JSON.parse(value) } })
    return body
  }
  const { release } = request('meta.json')
  const { entries } = request(release + '/summary.json')
  const detail = request(release + '/' + entry.symbol.replace(':', '-') + '.json')
  expect(entries[entry.symbol]).toMatchObject({
    marginOfSafety: null, comparisonEligible: false, comparisonStatus: 'unit_unverified',
    inputs: { pointEstimateAllowed: true },
  })
  expect(entries[entry.symbol].comparisonReasons).toContain('QUOTE_UNIT_UNVERIFIED')
  expect(detail.entry).toMatchObject({ marginOfSafety: null, comparisonEligible: false, inputs: { comparisonEligible: false } })
  expect(entries[entry.symbol].value).toBe(entry.value)
})

it('binds the signal artifact to its release and refuses invalid or stale selections', () => {
  const root = mkdtempSync(resolve(tmpdir(), 'valueprobe-delivery-'))
  try {
    for (const path of ['public/data', 'scripts/research/baseline-2026-12-20']) cpSync(resolve(path), resolve(root, path), { recursive: true })
    // Exercise the active -> paused transition even when committed main is paused.
    writeFileSync(resolve(root, 'public/data/signals.json'), signalArtifactText(buildSignalPolicy(root)))
    let handler
    policyDelivery(root).configureServer({ config: { base: '/' }, middlewares: { use: (callback) => { handler = callback } } })
    const request = (url) => {
      let body
      handler({ url }, { setHeader: () => {}, end: (value) => { body = value } })
      return body
    }
    const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
    const activeText = readFileSync(resolve(root, 'public/data/signals.json'), 'utf8')
    const activeMeta = JSON.parse(request('/data/valuation/meta.json'))
    expect(activeMeta.signals).toEqual({ file: 'signals.json', state: 'active', sha256: digest(activeText) })
    expect(request('/data/valuation/' + activeMeta.release + '/signals.json').toString()).toBe(activeText)
    expect(request('/data/signals.json').toString()).toBe(activeText)

    const pausedText = signalArtifactText(pauseSignalPolicy(JSON.parse(activeText), '2026-12-20T00:00:00.000Z'))
    writeFileSync(resolve(root, 'public/data/signals.json'), pausedText)
    const pausedMeta = JSON.parse(request('/data/valuation/meta.json'))
    expect(pausedMeta.release).not.toBe(activeMeta.release)
    expect(pausedMeta.signals).toEqual({ file: 'signals.json', state: 'paused', sha256: digest(pausedText) })
    expect(request('/data/valuation/' + pausedMeta.release + '/signals.json').toString()).toBe(pausedText)
    expect(request('/data/signals.json').toString()).toBe(pausedText)
    expect(JSON.parse(request('/data/valuation/' + activeMeta.release + '/signals.json'))).toBeNull()

    const invalid = JSON.parse(pausedText)
    invalid.rows = [{ symbol: 'SHSE:600000' }]
    writeFileSync(resolve(root, 'public/data/signals.json'), signalArtifactText(invalid))
    expect(() => request('/data/valuation/meta.json')).toThrow('selected signal artifact is invalid')

    const tampered = JSON.parse(activeText)
    tampered.rows[0].name += ' tampered'
    writeFileSync(resolve(root, 'public/data/signals.json'), signalArtifactText(tampered))
    expect(() => request('/data/valuation/meta.json')).toThrow(/selected signal artifact is stale/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

it('replaces a cached active signal release with the new paused release after a deploy', async () => {
  vi.resetModules()
  const active = buildSignalPolicy()
  const paused = pauseSignalPolicy(active, '2026-12-20T00:00:00.000Z')
  const meta = (release, state) => ({ schema: 1, release, policyVersion: POLICY_VERSION, generatedAt: '2026-12-20',
    universe: {}, coverage: {}, symbols: [], signals: { file: 'signals.json', state, sha256: 'a'.repeat(64) } })
  let deployed = false
  let metaCalls = 0
  const requests = vi.fn(async url => {
    if (url.endsWith('/meta.json')) {
      metaCalls += 1
      return json(deployed ? meta(current, 'paused') : meta(previous, 'active'))
    }
    if (url.includes(previous + '/signals.json')) return deployed ? new Response(null, { status: 404 }) : json(active)
    if (url.includes(current + '/signals.json')) return json(paused)
    return new Response(null, { status: 404 })
  })
  const json = body => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
  vi.stubGlobal('fetch', requests)
  const { getSignalArtifact, signalArtifactState, signalArtifactUrl } = await import('../../src/api/signals')
  expect((await getSignalArtifact()).state).toBe('active')
  expect(signalArtifactState.value).toBe('active')
  deployed = true
  expect((await getSignalArtifact()).state).toBe('paused')
  expect(signalArtifactState.value).toBe('paused')
  expect(signalArtifactUrl.value).toContain(current + '/signals.json')
  expect(metaCalls).toBe(2)
  expect(requests.mock.calls.some(([url]) => url.includes(previous + '/signals.json'))).toBe(true)
})
