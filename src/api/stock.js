import { registry } from '../data'
import { resolve } from './degrade'
import { manualStock } from './manual'
import { TTL } from './client'
import { track } from './tracking'
import { useDataStateStore } from '../store/dataState'
import { maskWithheldFinancials, maskWithheldStock } from '../lib/publicationWithholdings'
import { isKnownFactIssue } from '../config/knownFactIssues'

export async function getStock (symbol, options = {}) {
  const source = useDataStateStore()
  if (source.stateOf(symbol) === 'manual') return manualStock(symbol)
  const value = await resolve(symbol, 'stock', async () => {
    const { value, diagnostics } = await registry.fetchStockRecord(symbol, options)
    track(symbol, diagnostics, { replace: true })
    return value
  }, TTL.stock)
  // Apply outside the live fetcher too: a stale local cache is the fallback the
  // plan calls out, and it must not bypass the publication gate.
  const gated = maskWithheldStock(value, symbol)
  if (gated && gated._as_of) source.setMeta(symbol, { asOf: String(gated._as_of) })
  return gated
}

export async function getStockFinancial (symbol, view, params) {
  const source = useDataStateStore()
  if (source.stateOf(symbol) === 'manual') return null
  if (isKnownFactIssue(symbol)) return null
  const value = await resolve(symbol, 'financials', async () => {
    const result = await registry.fetchFinancials(symbol, view, params)
    track(symbol, result.diagnostics)
    return result.value
  }, TTL.financials)
  return maskWithheldFinancials(value, symbol)
}
