// The four currency questions are separate. The statement (reporting) currency
// discloses how the issuer reports; it does not magically relabel the vendor's
// standardized per-share numbers. Those numbers are what the model discounts,
// so valuation uses their actual currency after the recorded conversion path.
const CODE = value => /^[A-Z]{3}$/.test(value || '') ? value : null

export function statementCurrencyOf (stock) {
  const code = CODE(stock?.statement_currency) || CODE(stock?.reporting_currency)
  if (!code) return { code: null, source: null, sourceType: 'missing' }
  const evidence = stock?.statement_currency_evidence
  if (code === stock?.statement_currency && evidence && typeof evidence === 'object') {
    return {
      code,
      source: evidence.sourceUrl || evidence.url || null,
      sourceType: evidence.sourceType || null,
      sourceTier: evidence.sourceTier || null,
      evidenceStatus: evidence.evidenceStatus || null,
      sourceSha256: evidence.sourceSha256 || null,
      document: evidence.document || null,
      period: evidence.period || null,
      locator: evidence.locator || null,
      excerpt: evidence.excerpt || null,
      verifiedAt: evidence.verifiedAt || null,
    }
  }
  const source = stock?.reporting_currency_source || null
  const sourceType = !source ? 'missing'
    : source === 'market' ? 'market-convention'
      : String(source).startsWith('http') ? 'filing-url'
        : String(source).startsWith('us-gaap:') || String(source).startsWith('ifrs:') ? 'sec-xbrl-tag'
          : 'snapshot-field'
  return { code, source, sourceType, sourceTier: null, evidenceStatus: 'metadata-only', sourceSha256: null, document: null, period: null, locator: null, excerpt: null, verifiedAt: null }
}

export function valuationCurrencyOf (inputs, units = null) {
  const code = CODE(units?.perShareCurrency) || CODE(inputs?.unitBasis?.perShareCurrency) || CODE(inputs?.perShareCurrency)
  return code
    ? { code, source: 'standardized-per-share-currency', derivedFrom: 'unitBasis.perShareCurrency' }
    : { code: null, source: 'missing', derivedFrom: null }
}

function unitBasisOf (stock, inputs, units, statement) {
  const existing = inputs?.unitBasis || {}
  const perShare = valuationCurrencyOf(inputs, units)
  const path = units?.currencyPath || null
  return {
    quoteCurrency: inputs?.currency || units?.quoteCurrency || null,
    reportingCurrency: statement.code,
    originalPerShareCurrency: path?.sourceCurrency || existing.originalPerShareCurrency || null,
    perShareCurrency: perShare.code,
    perShareToQuoteFx: path?.sourceToQuoteFx ?? existing.perShareToQuoteFx ?? null,
    shareBasisToQuote: existing.shareBasisToQuote ?? units?.shareRatioToQuote ?? null,
    reconciliation: existing.reconciliation || null,
    valuationCurrency: perShare.code,
  }
}

export function buildCurrencyBasis (stock, inputs, units = null) {
  if (!inputs) return null
  const statement = statementCurrencyOf(stock)
  const perShare = valuationCurrencyOf(inputs, units)
  const path = units?.currencyPath || null
  const existing = inputs.unitBasis || {}
  const quoteCode = inputs.currency || units?.quoteCurrency || null
  const perShareCode = perShare.code
  return {
    schemaVersion: 2,
    reporting: {
      code: statement.code,
      source: statement.source,
      sourceType: statement.sourceType,
      sourceTier: statement.sourceTier,
      evidenceStatus: statement.evidenceStatus,
      sourceSha256: statement.sourceSha256,
      document: statement.document,
      period: statement.period,
      locator: statement.locator,
      excerpt: statement.excerpt,
      verifiedAt: statement.verifiedAt,
    },
    perShare: {
      code: perShareCode,
      originalCode: path?.sourceCurrency || existing.originalPerShareCurrency || null,
      fxToQuote: path?.sourceToQuoteFx ?? inputs.perShareFxToQuote ?? null,
      asOf: path?.asOf || stock?._as_of || null,
      source: path?.source || 'standardized-unit-record',
      conversion: path,
      shareBasisToQuote: existing.shareBasisToQuote ?? units?.shareRatioToQuote ?? null,
      reconciliation: existing.reconciliation || null,
    },
    quote: {
      code: quoteCode,
      source: stock?.quote_source || null,
      asOf: stock?.quote_as_of || null,
    },
    valuation: {
      code: perShareCode,
      source: perShare.source,
      derivedFrom: perShare.derivedFrom,
      formula: 'unitBasis.perShareCurrency (the currency of the standardized annual rows actually discounted)',
    },
  }
}

export function normalizedUnitBasis (stock, inputs, units = null) {
  return unitBasisOf(stock, inputs, units, statementCurrencyOf(stock))
}