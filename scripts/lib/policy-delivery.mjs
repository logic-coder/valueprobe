import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { peerRow } from '../../src/lib/peers.js'
import { parseSymbol } from '../../src/config/markets.js'
import { modelAllowsComparison, quoteAllowsComparison } from '../../src/lib/comparisonEligibility.js'

const prefix = 'data/valuation/'
import { POLICY_VERSION } from '../../src/lib/policy.js'
const full = 'public/data/intrinsic/' + POLICY_VERSION + '.json'
const manifest = 'public/data/manifest.json'
const publish = 'public/data/publish.json'

const SNAPSHOT_CURRENCY = { '¥': 'CNY', '￥': 'CNY', '$': 'USD', 'HK$': 'HKD', '€': 'EUR', '£': 'GBP' }
const snapshotCurrency = (value) => SNAPSHOT_CURRENCY[value] || (/^[A-Z]{3}$/.test(value || '') ? value : null)

export function policyDelivery (root = process.cwd()) {
  let cached
  const release = () => {
    const raw = readFileSync(resolve(root, full))
    const manifestBytes = readFileSync(resolve(root, manifest))
    const publishBytes = (() => { try { return readFileSync(resolve(root, publish)) } catch { return Buffer.from('{}') } })()
    if (cached?.raw.equals(raw) && cached.manifestBytes.equals(manifestBytes) && cached.publishBytes.equals(publishBytes)) return cached
    const { entries, ...meta } = JSON.parse(raw)
    const { status, batch, generatedAt, upstreamCheckedAt, latestPeriod } = JSON.parse(publishBytes)
    meta.publication = { status, batch, generatedAt, upstreamCheckedAt, latestPeriod }
    // One row shape for the list endpoints and the detail endpoint: a list is only as
    // good as the fields the detail carries, so both are built here, together.
    const summaries = {}
    const details = {}
    for (const [symbol, entry] of Object.entries(entries)) {
      const file = symbol.replace(':', '-') + '.json'
      const stock = JSON.parse(readFileSync(resolve(root, 'public/data', file), 'utf8'))
      const ratios = peerRow(stock, symbol)
      const { name, status, value, price, priceDate, marginOfSafety, comparisonStatus, reasons, asOf, inputs: { currency } } = entry
      const sameSnapshot = !comparisonStatus && ratios.price === price && stock.as_of === asOf
      // One shared rule decides quote comparability for list, detail and the app.
      const comparison = quoteAllowsComparison(entry, {
        price: ratios.price,
        priceDate: stock.quote_as_of ?? null,
        currency: snapshotCurrency(stock.currency ?? stock.price),
        asOf: stock.as_of ?? null,
      })
      const model = modelAllowsComparison(entry)
      const margin = comparison.eligible ? marginOfSafety : null
      const row = { name, status, value, price, priceDate, marginOfSafety: margin, comparisonStatus,
        comparisonEligible: comparison.eligible, comparisonReasons: comparison.reasons, reasons, asOf,
        inputs: { currency, pointEstimateAllowed: model.eligible, comparability: entry.inputs.comparability ?? null },
        pe: sameSnapshot ? ratios.pe : null, pb: sameSnapshot ? ratios.pb : null }
      summaries[symbol] = row
      details[symbol] = { ...entry, marginOfSafety: margin, comparisonEligible: comparison.eligible,
        comparisonReasons: comparison.reasons,
        inputs: { ...entry.inputs, comparisonEligible: comparison.eligible, comparisonReasons: comparison.reasons }, pe: row.pe, pb: row.pb }
    }
    // Include the derived representation so URLs also change when its schema changes.
    const id = createHash('sha256').update(raw).update(manifestBytes).update(publishBytes)
      .update(JSON.stringify(summaries)).digest('hex').slice(0, 20)
    cached = { raw, manifestBytes, publishBytes, id, meta: { ...meta, release: id, symbols: Object.keys(entries) }, entries, details, summaries }
    return cached
  }
  const payload = (d, name) => {
    if (name === 'meta.json') return d.meta
    if (!name.startsWith(d.id + '/')) return null
    name = name.slice(d.id.length + 1)
    if (name === 'summary.json') return { release: d.id, entries: d.summaries }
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
        if (!pathname.startsWith(mount)) return next()
        const body = payload(release(), pathname.slice(mount.length))
        res.statusCode = body ? 200 : 404
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(body))
      })
    },
    generateBundle () {
      const d = release()
      const names = ['meta.json', ...['summary.json', ...Object.keys(d.entries).map(s => s.replace(':', '-') + '.json')].map(s => d.id + '/' + s)]
      for (const name of names) this.emitFile({ type: 'asset', fileName: prefix + name, source: JSON.stringify(payload(d, name)) })
    },
  }
}
