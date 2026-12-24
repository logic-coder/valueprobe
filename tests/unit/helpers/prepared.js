import { PREPARED_STOCK_KIND, PREPARED_STOCK_SCHEMA_VERSION } from '../../../src/lib/stockRecord.js'

const CURRENCY = { '$': 'USD', 'HK$': 'HKD', '¥': 'CNY', 'CNY': 'CNY', USD: 'USD', HKD: 'HKD' }

/** Explicit bundle for synthetic V4 fixtures that do not need normalization. */
export function syntheticPrepared (stock, annual, units = {}) {
  const implied = units.perShareCurrency || CURRENCY[stock?.currency] || 'ZZZ'
  const withStatement = stock?.statement_currency ? stock : {
    ...stock, statement_currency: stock?.reporting_currency || 'ZZZ',
  }
  return {
    kind: PREPARED_STOCK_KIND,
    schemaVersion: PREPARED_STOCK_SCHEMA_VERSION,
    stock: withStatement,
    annual,
    units: { quoteCurrency: CURRENCY[stock?.currency] || implied, perShareCurrency: implied, ...units },
  }
}