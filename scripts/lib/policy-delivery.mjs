import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { peerRow } from '../../src/lib/peers.js'
import { parseSymbol } from '../../src/config/markets.js'
import { modelAllowsComparison, quoteAllowsComparison } from '../../src/lib/comparisonEligibility.js'
import { withholdPublishedEntry } from '../../src/lib/publicationWithholdings.js'
import { validateSignalArtifact } from '../../src/lib/signalPolicyArtifact.js'
import { verifySignalPolicy } from '../signal-policy.mjs'

const prefix = 'data/valuation/'
import { POLICY_VERSION } from '../../src/lib/policy.js'
const full = 'public/data/intrinsic/' + POLICY_VERSION + '.json'
const manifest = 'public/data/manifest.json'
const publish = 'public/data/publish.json'
const selectedSignals = 'public/data/signals.json'

const SNAPSHOT_CURRENCY = { '¥': 'CNY', '￥': 'CNY', '$': 'USD', 'HK$': 'HKD', '€': 'EUR', '£': 'GBP' }
const snapshotCurrency = (value) => SNAPSHOT_CURRENCY[value] || (/^[A-Z]{3}$/.test(value || '') ? value : null)

export function policyDelivery (root = process.cwd()) {
  let cached
  const release = () => {
    const raw = readFileSync(resolve(root, full))
    const manifestBytes = readFileSync(resolve(root, manifest))
    const publishBytes = (() => { try { return readFileSync(resolve(root, publish)) } catch { return Buffer.from('{}') } })()
    const signalBytes = readFileSync(resolve(root, selectedSignals))
    if (cached?.raw.equals(raw) && cached.manifestBytes.equals(manifestBytes) && cached.publishBytes.equals(publishBytes) && cached.signalBytes.equals(signalBytes)) return cached
    const signal = JSON.parse(signalBytes)
    if (!validateSignalArtifact(signal)) throw new Error('selected signal artifact is invalid')
    const signalCheck = verifySignalPolicy(root)
    if (!signalCheck.ok) throw new Error('selected signal artifact is stale: ' + signalCheck.reason)
    const { entries, ...meta } = JSON.parse(raw)
    const { status, batch, generatedAt, upstreamCheckedAt, latestPeriod } = JSON.parse(publishBytes)
    meta.publication = { status, batch, generatedAt, upstreamCheckedAt, latestPeriod }
    // One row shape for the list endpoints and the detail endpoint: a list is only as
    // good as the fields the detail carries, so both are built here, together.
    const summaries = {}
    const details = {}
    for (const [symbol, artifactEntry] of Object.entries(entries)) {
      // The artifact is already gated; applying the same rule here also covers
      // an older release body that predates the issue register.
      const entry = withholdPublishedEntry(artifactEntry, symbol)
      const file = symbol.replace(':', '-') + '.json'
      const stock = JSON.parse(readFileSync(resolve(root, 'public/data', file), 'utf8'))
      const ratios = peerRow(stock, symbol)
      const { name, status, value, price, priceDate, marginOfSafety, comparisonStatus, reasons, asOf, inputs: { currency } } = entry
      const sameSnapshot = !entry.withheld && !comparisonStatus && ratios.price === price && stock.as_of === asOf
      // One shared rule decides quote comparability for list, detail and the app.
      const comparison = quoteAllowsComparison(entry, {
        price: ratios.price,
        priceDate: stock.quote_as_of ?? null,
        currency: snapshotCurrency(stock.currency ?? stock.price),
        asOf: stock.as_of ?? null,
      })
      const model = modelAllowsComparison(entry)
      const margin = comparison.eligible ? marginOfSafety : null
      const row = { name, status, value, price, priceDate, marginOfSafety: margin, scenarioMarginOfSafety: comparison.eligible ? null : (entry.scenarioMarginOfSafety ?? null), comparisonStatus,
        comparisonEligible: comparison.eligible, comparisonReasons: comparison.reasons, reasons, asOf,
        inputs: { currency, pointEstimateAllowed: model.eligible, comparability: entry.inputs.comparability ?? null },
        pe: sameSnapshot ? ratios.pe : null, pb: sameSnapshot ? ratios.pb : null,
        ...(entry.withheld ? { withheld: entry.withheld } : {}) }
      summaries[symbol] = row
      details[symbol] = { ...entry, marginOfSafety: margin, comparisonEligible: comparison.eligible,
        comparisonReasons: comparison.reasons,
        inputs: { ...entry.inputs, comparisonEligible: comparison.eligible, comparisonReasons: comparison.reasons }, pe: row.pe, pb: row.pb }
    }
    // Include the derived representation so URLs also change when its schema changes.
    const id = createHash('sha256').update(raw).update(manifestBytes).update(publishBytes).update(signalBytes)
      .update(JSON.stringify(summaries)).digest('hex').slice(0, 20)
    const signalSha256 = createHash('sha256').update(signalBytes).digest('hex')
    cached = { raw, manifestBytes, publishBytes, signalBytes, signal, id, entries, details, summaries,
      meta: { ...meta, release: id, symbols: Object.keys(entries), signals: { file: 'signals.json', state: signal.state, sha256: signalSha256 } } }
    return cached
  }
  const payload = (d, name) => {
    if (name === 'meta.json') return d.meta
    if (!name.startsWith(d.id + '/')) return null
    name = name.slice(d.id.length + 1)
    if (name === 'summary.json') return { release: d.id, entries: d.summaries }
    if (name === 'signals.json') return d.signal
    const match = /^([A-Z]+)-([A-Z0-9.^-]+)\.json$/.exec(name)
    if (!match) return null
    const parsed = parseSymbol(match[1] + ':' + match[2])
    const entry = parsed.ok && d.details[parsed.symbol]
    return entry ? { release: d.id, entry } : null
  }
  return {
    name: 'valueprobe-policy-delivery',
    configureServer (server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url.split('?')[0]
        const mount = server.config.base + prefix
        if (pathname === server.config.base + 'data/signals.json') {
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(release().signalBytes)
          return
        }
        if (!pathname.startsWith(mount)) return next()
        const name = pathname.slice(mount.length)
        const d = release()
        const body = payload(d, name)
        res.statusCode = body ? 200 : 404
        res.setHeader('Content-Type', 'application/json')
        res.end(name === d.id + '/signals.json' ? d.signalBytes : JSON.stringify(body))
      })
    },
    generateBundle () {
      const d = release()
      const names = ['meta.json', ...['summary.json', 'signals.json', ...Object.keys(d.entries).map(s => s.replace(':', '-') + '.json')].map(s => d.id + '/' + s)]
      for (const name of names) {
        const source = name === d.id + '/signals.json' ? d.signalBytes : JSON.stringify(payload(d, name))
        this.emitFile({ type: 'asset', fileName: prefix + name, source })
      }
      // The legacy download is the already verified release artifact, not a second file.
      this.emitFile({ type: 'asset', fileName: 'data/signals.json', source: d.signalBytes })
    },
  }
}
