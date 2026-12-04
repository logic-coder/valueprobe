import assert from 'node:assert/strict'

const DAY = 86400000
const positive = (value) => Number.isFinite(value) && value > 0
const nonnegative = (value) => Number.isFinite(value) && value >= 0

function isoDay (value) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/)
  const timestamp = Date.parse(value)
  assert.ok(Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value)
  return timestamp / DAY
}

/** Trace the completed, documented transactions on a proportional ordinary-share claim. */
export function traceEntryClaim ({ cik, entryAt, through, discountRatePct, events }) {
  assert.ok(Number.isSafeInteger(cik) && cik > 0 && positive(discountRatePct))
  const origin = isoDay(entryAt)
  const end = isoDay(through)
  assert.ok(end > origin)
  let previousDay = origin
  const eventIds = new Set()
  let paths = [{ choices: {}, shares: new Map([[cik, 1]]), cash: [] }]
  for (const event of events) {
    const day = isoDay(event.effectiveAt)
    assert.ok(day > origin && day >= previousDay && !eventIds.has(event.id) && typeof event.id === 'string' && event.id.length > 0)
    assert.ok(Number.isSafeInteger(event.cik) && event.cik > 0)
    assert.match(event.source, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//i)
    assert.ok(['exchange', 'spin-off', 'distribution', 'extinguishment'].includes(event.kind))
    assert.ok(Array.isArray(event.terms) && event.terms.length && new Set(event.terms.map(({ id }) => id)).size === event.terms.length)
    const cashAt = event.cashAt ?? event.effectiveAt
    assert.ok(isoDay(cashAt) >= day)
    if (event.recordAt) {
      const record = isoDay(event.recordAt)
      assert.ok(record > origin && record <= day && event.cik === cik && previousDay <= record,
        'An explicit earlier record date requires an unchanged entry claim through distribution')
    }
    previousDay = day
    eventIds.add(event.id)
    for (const { id, cashUSD, successors } of event.terms) {
      assert.ok(typeof id === 'string' && id.length && nonnegative(cashUSD) && Array.isArray(successors))
      const valid = {
        exchange: positive(cashUSD) || successors.length > 0,
        'spin-off': cashUSD === 0 && successors.length > 0,
        distribution: positive(cashUSD) && successors.length === 0,
        extinguishment: cashUSD === 0 && successors.length === 0,
      }
      assert.ok(valid[event.kind])
      assert.equal(new Set(successors.map(({ cik }) => cik)).size, successors.length)
      for (const item of successors) {
        assert.ok(Number.isSafeInteger(item.cik) && item.cik > 0 && item.cik !== event.cik && positive(item.shares))
      }
    }
    if (day > end) continue
    assert.ok(paths.some(({ shares }) => shares.has(event.cik)), `No continuing claim for ${event.id}`)
    paths = paths.flatMap((path) => {
      const quantity = path.shares.get(event.cik)
      if (quantity == null) return [path]
      return event.terms.map((term) => {
        const shares = new Map(path.shares)
        if (event.kind === 'exchange' || event.kind === 'extinguishment') shares.delete(event.cik)
        for (const successor of term.successors) {
          const updated = (shares.get(successor.cik) ?? 0) + quantity * successor.shares
          assert.ok(positive(updated))
          shares.set(successor.cik, updated)
        }
        const amountUSD = quantity * term.cashUSD
        assert.ok(nonnegative(amountUSD))
        const cash = amountUSD === 0 ? path.cash : [...path.cash, { event: event.id, receivedAt: cashAt,
          timingBasis: event.cashAt ? 'reported-payment-date' : 'effective-date', amountUSD }]
        const choices = event.terms.length === 1 ? path.choices : { ...path.choices, [event.id]: term.id }
        return { choices, shares, cash }
      })
    })
  }
  return paths.map(({ choices, shares, cash }) => {
    const cashEvents = cash.filter(({ receivedAt }) => receivedAt <= through)
    const presentValueUSD = cashEvents.reduce((total, event) => total + event.amountUSD /
      (1 + discountRatePct / 100) ** ((isoDay(event.receivedAt) - origin) / 365.25), 0)
    return { choices, sharesAfterReviewedEvents: [...shares].sort(([left], [right]) => left - right).map(([cik, shares]) => ({ cik, shares })),
      cashEvents, outstandingCashEntitlements: cash.filter(({ receivedAt }) => receivedAt > through),
      cashEntitlementsPresentValueUSD: Number(presentValueUSD.toFixed(6)) }
  })
}
