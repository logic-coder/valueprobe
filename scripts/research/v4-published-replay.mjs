import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fundamentalsFromFacts } from '../../src/data/providers/edgar-xbrl.js'
import { policyDiscountRate, publishedValue } from '../../src/lib/policy.js'
import { standardizeStock } from '../../src/lib/stockRecord.js'
import { buildFinalHoldoutPanel } from './build-v4-research-panel.mjs'
import { reconcilePublishedOutcome } from './v4-published-outcome.mjs'

// Both the validation artifact and the retrospective replay must score exactly
// what the published policy writes, so they share this one preparation path.
export function preparePublishedInputs ({ currentInputs = false } = {}) {
  const publishedValues = new Map()
  const { panel, panelSha256 } = buildFinalHoldoutPanel({ check: true,
    onPreparedInputs (cik, stock, annual, options, { symbol, facts }) {
      assert.ok(!publishedValues.has(cik), `Duplicate replay for issuer ${cik}`)
      if (currentInputs) {
        const { fields, financials } = fundamentalsFromFacts(symbol, facts)
        const currentPrepared = standardizeStock({ ...fields, financials, price: stock.price, as_of: options.generatedAt, quote_as_of: stock.quote_as_of })
        publishedValues.set(cik, publishedValue(currentPrepared, options))
        return
      }
      publishedValues.set(cik, publishedValue(options.prepared, options))
    } })
  const claimBytes = readFileSync(new URL('./v4-evidence/published-outcome-claim-corrections-2016.json', import.meta.url))
  const { distributions } = JSON.parse(claimBytes)
  const claimEvidenceSha256 = createHash('sha256').update(claimBytes).digest('hex')
  assert.ok(distributions.every(event => panel.companies.some(company => company.cik === event.cik)))
  const publishedOutcomes = new Map(panel.companies.map(company => {
    const forecast = company.v3Forecasts.find(row => row.decisionAt === company.decisionAt)
    const discountRatePct = Number.isFinite(forecast?.rate?.yieldPct) ? policyDiscountRate(forecast.rate.yieldPct) : null
    return [company.cik, reconcilePublishedOutcome(company, {
      decisionAt: company.decisionAt, entryAt: forecast?.entryAt ?? null, discountRatePct,
      claimEvents: distributions.filter(event => event.cik === company.cik),
    })]
  }))
  return { panel, panelSha256, publishedValues, publishedOutcomes, claimEvidenceSha256 }
}
