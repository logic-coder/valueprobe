import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LISTING_GROUPS, V4_LISTING_GROUPS } from '../../src/data/listingGroups'
import { POLICY_V1_HASH, POLICY_V4_HASH, POLICY_VERSION } from '../../src/lib/policy'
import { isKnownReason, isKnownWarning } from '../../src/lib/reasons'
import { crossListingReview, readRates } from '../../scripts/lib/policy-artifact.mjs'

// Contract for the committed public data a static deploy reads directly with no
// build step: artifact, manifest, catalog, rates and snapshots must describe one
// policy version and one universe. Runs offline, so CI can gate a data refresh
// before Pages publishes it.
const root = process.cwd()
const DATA = resolve(root, 'public/data')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const sha256 = (body) => createHash('sha256').update(body).digest('hex')
const SNAPSHOT_FILE = /^[A-Z]{2,}-.+\.json$/
const symbolOf = (name) => name.replace(/\.json$/, '').replace(/^([A-Z]+)-/, '$1:')
const snapshotFiles = readdirSync(DATA).filter((name) => SNAPSHOT_FILE.test(name)).sort()
const snapshotSymbols = snapshotFiles.map(symbolOf)

const artifact = readJson('public/data/intrinsic/' + POLICY_VERSION + '.json')
const manifest = readJson('public/data/manifest.json')
const catalog = readJson('public/data/catalog.json')
const rates = readJson('public/data/rates.json')
const watchlist = readJson('scripts/watchlist.json')
const entries = Object.entries(artifact.entries)

describe('cross-listing gap review', () => {
  const row = (id, gap) => ({ id, valueDiffPct: gap })

  it('requires review only above the material-gap threshold', () => {
    expect(crossListingReview(row('NEW', 25), '2026-11-27')).toEqual({ required: false, allowed: true, reason: null })
    expect(crossListingReview(row('NEW', -25.01), '2026-11-27')).toMatchObject({ required: true, allowed: false, reason: 'review-missing' })
    expect(crossListingReview(row('NEW', null), '2026-11-27').required).toBe(false)
  })

  it('allows BYD only inside its dated cap and blocks expiry or a wider gap', () => {
    expect(crossListingReview(row('BYD', -75.11), '2026-12-13')).toMatchObject({ required: true, allowed: true })
    expect(crossListingReview(row('BYD', -75.11), '2027-03-13')).toMatchObject({ allowed: true })
    expect(crossListingReview(row('BYD', -75.11), '2027-03-14')).toMatchObject({ allowed: false, reason: 'expired-or-undated' })
    expect(crossListingReview(row('BYD', -80.01), '2026-12-13')).toMatchObject({ allowed: false, reason: 'gap-over-review-cap' })
    expect(crossListingReview(row('BYD', -75.11), '2026-12-12')).toMatchObject({ allowed: false, reason: 'expired-or-undated' })
  })

  it('publishes the material-gap reason for the reviewed pair', () => {
    const byd = artifact.crossListing.find((row) => row.id === 'BYD')
    expect(byd.status).toBe('input-mismatch')
    expect(byd.reasons).toContain('VALUE_GAP')
  })
})

describe('policy pin', () => {
  it('is built from the current public policy', () => {
    expect(artifact.schema).toBe(1)
    expect(manifest.schema).toBe(1)
    expect(artifact.policyVersion).toBe(POLICY_VERSION)
    expect(manifest.policyVersion).toBe(POLICY_VERSION)
    const expectedHash = POLICY_VERSION === 'v4' ? POLICY_V4_HASH : POLICY_V1_HASH
    expect(artifact.policyHash).toBe(expectedHash)
    expect(manifest.policyHash).toBe(expectedHash)
  })
})

describe('public universe', () => {
  it('declares, snapshots, catalogues and values the same names', () => {
    const size = watchlist.length
    expect(size).toBeGreaterThan(0)
    expect(new Set(watchlist).size).toBe(size)
    expect(artifact.universe).toEqual({ declared: size, snapshots: size, missing: [] })
    expect(manifest.universe).toEqual(artifact.universe)
    expect(manifest.counts.snapshots).toBe(size)
    expect([...watchlist].sort()).toEqual([...snapshotSymbols].sort())
    expect(catalog.map((row) => row.symbol).sort()).toEqual([...snapshotSymbols].sort())
    expect(Object.keys(artifact.entries).sort()).toEqual([...snapshotSymbols].sort())
  })

  it('names each snapshot file after the record inside it', () => {
    for (const name of snapshotFiles) {
      const raw = readJson('public/data/' + name)
      expect(raw.exchange_ + ':' + raw.symbol).toBe(symbolOf(name))
      expect(raw.as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })
})

describe('manifest', () => {
  it('lists every shipped file with the bytes on disk', () => {
    const expected = ['catalog.json', 'rates.json', 'intrinsic/v3-current.json', 'signals.json', ...snapshotFiles].sort()
    const names = manifest.files.map((file) => file.name)
    expect([...names].sort()).toEqual(expected)
    expect(new Set(names).size).toBe(names.length)
    for (const file of manifest.files) {
      const body = readFileSync(resolve(DATA, file.name))
      expect(file.bytes).toBe(body.length)
      expect(file.sha256).toBe(sha256(body))
    }
  })
})

describe('rates', () => {
  it('publishes the committed rows and the HKD USD proxy', () => {
    expect(Number(rates.CNY.value)).toBeGreaterThan(0)
    expect(Number(rates.USD.value)).toBeGreaterThan(0)
    expect(artifact.rates.CNY.value).toBe(Number(rates.CNY.value))
    expect(artifact.rates.CNY.asOf).toBe(rates.CNY.as_of)
    expect(artifact.rates.USD.value).toBe(Number(rates.USD.value))
    expect(artifact.rates.USD.asOf).toBe(rates.USD.as_of)
    expect(artifact.rates.HKD).toMatchObject({
      value: artifact.rates.USD.value,
      asOf: artifact.rates.USD.asOf,
      source: 'usd_proxy',
      proxy: 'USD',
    })
    expect(manifest.rates).toEqual(artifact.rates)
  })
})

describe('entries', () => {
  it('are self-consistent and carry the disclosed rate row', () => {
    for (const [symbol, entry] of entries) {
      expect(entry.symbol).toBe(symbol)
      expect(['ok', 'refused']).toContain(entry.status)
      if (entry.status === 'ok') {
        expect(Number.isFinite(entry.value)).toBe(true)
        expect(entry.value).toBeGreaterThan(0)
        expect(entry.reasons).toEqual([])
      } else {
        expect(entry.value).toBeNull()
        expect(entry.reasons.length).toBeGreaterThan(0)
      }
      expect(entry.inputs?.rate).toBeTruthy()
      expect(Number.isFinite(entry.inputs.rate.value)).toBe(true)
      expect(entry.inputs.rate.value).toBeGreaterThan(0)
      expect(typeof entry.inputs.rate.source).toBe('string')
      expect(entry.ratesAsOf).toBe(entry.inputs.rate.asOf)
      expect(['owner', 'residual', 'withheld']).toContain(entry.inputs.model)
      if (entry.withheld) {
        expect(entry.status).toBe('refused')
        expect(entry.inputs.model).toBe('withheld')
        expect(entry.reasons).toContain('KNOWN_FACT_ISSUE_WITHHELD')
      } else {
        expect(['owner', 'residual']).toContain(entry.inputs.model)
      }
      expect(['CNY', 'USD', 'HKD']).toContain(entry.inputs.currency)
      expect(Array.isArray(entry.reasons)).toBe(true)
      expect(Array.isArray(entry.warnings)).toBe(true)
      for (const code of entry.reasons) expect(isKnownReason(code)).toBe(true)
      for (const code of entry.warnings) expect(isKnownWarning(code)).toBe(true)
      expect(new Set(entry.reasons).size).toBe(entry.reasons.length)
      expect(new Set(entry.warnings).size).toBe(entry.warnings.length)
    }
  })
})

describe('coverage', () => {
  it('matches a recount of the published entries', () => {
    const recount = { valued: 0, refused: 0, reasons: {}, warnings: {}, models: {}, currencies: {} }
    for (const [, entry] of entries) {
      if (entry.status === 'ok') recount.valued++
      else recount.refused++
      for (const code of entry.reasons) recount.reasons[code] = (recount.reasons[code] || 0) + 1
      for (const code of entry.warnings) recount.warnings[code] = (recount.warnings[code] || 0) + 1
      recount.models[entry.inputs.model] = (recount.models[entry.inputs.model] || 0) + 1
      recount.currencies[entry.inputs.currency] = (recount.currencies[entry.inputs.currency] || 0) + 1
    }
    expect(artifact.coverage).toEqual(recount)
    expect(manifest.counts).toEqual({ snapshots: snapshotFiles.length, valued: recount.valued, refused: recount.refused })
  })
})

describe('freshness metadata', () => {
  it('records a valid generation date without making the suite clock-dependent', () => {
    // Age is disclosed by npm run verify:data (warning) and by the value's own
    // STALE_DATA / STALE_PRICE codes; a clock-based assertion here would turn an
    // old checkout into a red test for reasons the code cannot fix.
    expect(artifact.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(manifest.generatedAt).toBe(artifact.generatedAt)
  })
})

describe('snapshot rate domain', () => {
  it('keeps zero and negative observations and rejects only blanks', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vp-rates-'))
    mkdirSync(join(dir, 'data'))
    writeFileSync(join(dir, 'data/rates.json'), JSON.stringify({
      CNY: { value: 0, as_of: '2026-11-18' },
      USD: { value: -0.2, as_of: '2026-11-18' },
    }))
    const rows = readRates(dir, 'data').rates
    expect(rows.CNY).toEqual({ value: 0, asOf: '2026-11-18', source: 'snapshot' })
    expect(rows.USD.value).toBe(-0.2)
    expect(rows.HKD.value).toBe(-0.2)
  })
})

describe('cross-listing report', () => {
  it('covers the ten v4 diagnostic pairs and flags the BYD and SMIC input mismatches', () => {
    const rows = artifact.crossListing
    expect(rows).toHaveLength(10)
    expect(rows.map((row) => row.id)).toEqual(V4_LISTING_GROUPS.map((group) => group.id))
    expect(rows.find((row) => row.id === 'SMIC')).toMatchObject({ status: 'input-mismatch', aPointEstimateAllowed: false, hPointEstimateAllowed: false })
    expect(LISTING_GROUPS).toHaveLength(9)
    for (const row of rows) {
      const group = V4_LISTING_GROUPS.find((item) => item.id === row.id)
      expect(row.a).toBe(group.a)
      expect(row.h).toBe(group.h)
      expect(['aligned', 'input-mismatch', 'not-valued']).toContain(row.status)
    }
    expect(rows.find((row) => row.id === 'BYD').status).toBe('input-mismatch')
  })

  it('explains the gap input by input in the A-share currency', () => {
    const byd = artifact.crossListing.find((row) => row.id === 'BYD')
    expect(byd.reasons).toEqual(expect.arrayContaining(['EPS_BASIS', 'GROWTH']))
    expect(byd.bridge.eps.diffPct).toBe(byd.epsFxDiffPct)
    expect(byd.bridge.growth.diffPp).toBe(byd.growthDiffPp)
    expect(byd.bridge.book.hInA).toBeGreaterThan(0)
    const icbc = artifact.crossListing.find((row) => row.id === 'ICBC')
    expect(icbc.status).toBe('aligned')
    expect(icbc.bridge.eps.diffPct).toBe(icbc.epsFxDiffPct)
    expect(icbc.reasons).toEqual(Math.abs(icbc.bridge.discountRate.diffPp) >= 1 ? ['RATE_CURRENCY'] : [])
    expect(icbc.valueHInA).toBeCloseTo(icbc.valueH / icbc.fxToA, 4)
    const smic = artifact.crossListing.find((row) => row.id === 'SMIC')
    expect(smic.status).toBe('input-mismatch')
    expect(smic.reasons).toEqual(expect.arrayContaining(['EPS_BASIS', 'VALUE_GAP']))
  })

  it('uses each listing’s standardized amount currency for the required return', () => {
    // The A-share amount series is CNY and the H-share series is HKD after the
    // recorded CNY→HKD conversion. Rates follow those actual currencies; they
    // must not be forced equal merely because both issuers report in CNY.
    const valued = artifact.crossListing.filter((row) => row.valueA != null && row.valueH != null)
    expect(valued.length).toBeGreaterThan(0)
    for (const row of valued) {
      const a = artifact.entries[row.a]
      const h = artifact.entries[row.h]
      expect(row.bridge.discountRate.a, row.id).toBe(a.inputs.discountRate)
      expect(row.bridge.discountRate.h, row.id).toBe(h.inputs.discountRate)
      expect(row.bridge.discountRate.diffPp, row.id).toBeCloseTo(a.inputs.discountRate - h.inputs.discountRate, 4)
      expect(a.inputs.valuationCurrency, row.id).toBe('CNY')
      expect(h.inputs.valuationCurrency, row.id).toBe('HKD')
    }
  })
})
