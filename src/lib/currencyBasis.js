// Four currency questions stay separate. The reporting basis is the currency of
// the audited statements; per-share figures have already been standardized to
// quote units; the quote is the market unit; the valuation basis drives the
// discount rate and terminal growth. Every entry names its origin.
export function buildCurrencyBasis (stock, inputs) {
  if (!inputs) return null
  const unit = inputs.unitBasis || {}
  const reportingCode = inputs.reportingCurrency || null
  const quoteCode = inputs.currency || null
  const perShareCode = inputs.perShareCurrency || null
  return {
    reporting: {
      code: reportingCode,
      source: stock?.reporting_currency_source || inputs.reportingCurrencySource || null,
      sourceName: stock?.reporting_currency_source || inputs.reportingCurrencySource || null,
      asOf: stock?._as_of || null,
      period: stock?.eps_as_of || null,
    },
    perShare: {
      code: perShareCode,
      originalCode: unit.originalPerShareCurrency || null,
      fxToQuote: inputs.perShareFxToQuote ?? null,
      shareBasisToQuote: unit.shareBasisToQuote ?? null,
      source: 'standardized-unit-record',
      reconciliation: unit.reconciliation || null,
    },
    quote: {
      code: quoteCode,
      source: stock?.quote_source || null,
      asOf: stock?.quote_as_of || null,
    },
    valuation: {
      code: reportingCode,
      source: 'reporting-currency-required-return',
      derivedFrom: 'reporting',
    },
  }
}
