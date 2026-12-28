#!/usr/bin/env node
// Reproducible FY2025 pre-entry source-field audit for the frozen v4 bank
// residual-income validation. It never reads or scores FY2027-FY2029
// outcomes. The compact snapshot preserves every FY2025 10-K fact returned
// by SEC companyfacts plus the FY2025 annual statement rows used for A/H
// issuers. Raw-source hashes pin the fetch layer without committing ~190MB
// of companyfacts JSON.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync, gunzipSync } from 'node:zlib'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const SOURCE_AUDIT_PATH = 'docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json'
export const SOURCE_SNAPSHOT_PATH = 'scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz'
export const SOURCE_AUDIT_ROLE = 'v4-bank-residual-income-outcome-source-audit'
export const SOURCE_SNAPSHOT_ROLE = 'v4-bank-residual-income-source-snapshot'
export const SOURCE_AUDIT_DATE = '2026-12-28'
export const DEFAULT_RAW_DIR = 'tmp-bank-outcome-audit'
const LEDGER_PATH = 'scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json'
const TICKER_MAP_PATH = 'scripts/research/v4-evidence/sec-company-tickers-exchange-2026-12-18.json'
const FIELD_KEYS = ['netIncomeToCommon', 'tangibleCommonEquity', 'commonDividends', 'commonRepurchases', 'commonIssuance']
const MARKETS = ['US', 'A-share', 'HK']
const A_SHARE_STATEMENTS = [['balance', 'balance'], ['profit', 'profit'], ['cash', 'cash']]
const HK_STATEMENTS = [['balance', '资产负债表'], ['profit', '利润表'], ['cash', '现金流量表']]

const readText = (path) => readFileSync(resolve(ROOT, path), 'utf8')
const readJson = (path) => JSON.parse(readText(path))
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n'
const canonicalJson = (value) => JSON.stringify(value)
const finite = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))

export function readSourceSnapshot () {
  const bytes = readFileSync(resolve(ROOT, SOURCE_SNAPSHOT_PATH))
  return JSON.parse(gunzipSync(bytes).toString('utf8'))
}

export function sourceSnapshotContentSha256 (snapshot) {
  return sha256(canonicalJson(snapshot))
}

export function sourceFilesDigest (sourceFiles) {
  const rows = (sourceFiles ?? []).map((row) => ({ file: row.file, sha256: row.sha256, bytes: row.bytes }))
    .sort((a, b) => a.file.localeCompare(b.file))
  return sha256(JSON.stringify(rows))
}

function filteredCompanyFacts (companyfacts) {
  const facts = {}
  for (const [namespace, concepts] of Object.entries(companyfacts?.facts ?? {})) {
    for (const [name, concept] of Object.entries(concepts)) {
      const units = {}
      for (const [unit, rows] of Object.entries(concept?.units ?? {})) {
        const keep = (Array.isArray(rows) ? rows : []).filter((row) =>
          row.form === '10-K' && row.end === '2025-12-31' &&
          typeof row.filed === 'string' && row.filed >= '2026-01-01')
        if (keep.length) units[unit] = keep
      }
      if (Object.keys(units).length) {
        facts[namespace] ??= {}
        facts[namespace][name] = { label: concept.label ?? null, units }
      }
    }
  }
  return facts
}

function rawSourceRecord ({ kind, symbol, market, file, bytes, extra = {} }) {
  return {
    kind,
    symbol,
    market,
    file,
    sha256: sha256(bytes),
    bytes: bytes.length,
    ...extra,
  }
}

export function buildSourceSnapshotFromRaw ({ rawDir = DEFAULT_RAW_DIR } = {}) {
  const ledger = readJson(LEDGER_PATH)
  const tickerMap = readJson(TICKER_MAP_PATH)
  const tickerRows = new Map(tickerMap.data.map((row) => [row[2], row]))
  const base = resolve(ROOT, rawDir)
  const sourceFiles = []
  const usFacts = {}
  const ahStatements = {}
  for (const issuer of ledger.issuers) {
    const symbol = issuer.canonicalSymbol
    if (/^(NYSE|NASDAQ):/.test(symbol)) {
      const ticker = symbol.split(':')[1]
      const tickerRow = tickerRows.get(ticker)
      if (!tickerRow) throw Error('Missing SEC CIK mapping for ' + symbol)
      const cik = String(tickerRow[0]).padStart(10, '0')
      const relative = 'companyfacts/CIK' + cik + '.json'
      const bytes = readFileSync(resolve(base, relative))
      const companyfacts = JSON.parse(bytes.toString('utf8'))
      const facts = filteredCompanyFacts(companyfacts)
      if (!Object.keys(facts).length) throw Error('No FY2025 10-K facts for ' + symbol)
      usFacts[symbol] = { cik: Number(cik), entityName: companyfacts.entityName ?? null, facts }
      sourceFiles.push(rawSourceRecord({
        kind: 'sec-companyfacts', symbol, market: 'US', file: relative, bytes,
        extra: { cik: Number(cik), url: 'https://data.sec.gov/api/xbrl/companyfacts/CIK' + cik + '.json' },
      }))
    } else if (/^(SHSE|SZSE):/.test(symbol)) {
      const code = symbol.split(':')[1]
      const prefix = (symbol.startsWith('SHSE:') ? 'SH' : 'SZ') + code
      ahStatements[symbol] = {}
      for (const [kind, fileStem] of A_SHARE_STATEMENTS) {
        const relative = 'akshare/' + fileStem + '-' + code + '.json'
        const bytes = readFileSync(resolve(base, relative))
        const allRows = JSON.parse(bytes.toString('utf8'))
        const rows = allRows.filter((row) => String(row.REPORT_DATE).startsWith('2025-12-31'))
        if (!rows.length) throw Error('No FY2025 ' + kind + ' rows for ' + symbol)
        ahStatements[symbol][kind] = rows
        sourceFiles.push(rawSourceRecord({
          kind: 'eastmoney-annual', symbol, market: 'A-share', file: relative, bytes,
          extra: { statement: kind, query: 'ak.stock_' + (kind === 'balance' ? 'balance_sheet' : kind === 'profit' ? 'profit_sheet' : 'cash_flow_sheet') + '_by_yearly_em(symbol=' + prefix + ')' },
        }))
      }
    } else if (symbol === 'HKSE:00005') {
      ahStatements[symbol] = {}
      for (const [kind, label] of HK_STATEMENTS) {
        const relative = 'akshare/hk-' + kind + '-00005.json'
        const bytes = readFileSync(resolve(base, relative))
        const allRows = JSON.parse(bytes.toString('utf8'))
        const rows = allRows.filter((row) => String(row.REPORT_DATE).startsWith('2025-12-31'))
        if (!rows.length) throw Error('No FY2025 ' + kind + ' rows for ' + symbol)
        ahStatements[symbol][kind] = rows
        sourceFiles.push(rawSourceRecord({
          kind: 'eastmoney-annual', symbol, market: 'HK', file: relative, bytes,
          extra: { statement: kind, query: "ak.stock_financial_hk_report_em(stock='00005', symbol='" + label + "', indicator='年度')" },
        }))
      }
    } else {
      throw Error('Unexpected canonical issuer ' + symbol)
    }
  }
  return {
    schemaVersion: 1,
    role: SOURCE_SNAPSHOT_ROLE,
    auditDate: SOURCE_AUDIT_DATE,
    period: 'FY2025',
    outcomeRead: false,
    preparedAt: SOURCE_AUDIT_DATE,
    registrationId: ledger.registrationId,
    purpose: 'Compact, hash-pinned FY2025 pre-entry source snapshot used to rebuild the bank outcome source-field audit. No FY2027-FY2029 outcome rows are present.',
    scope: { listingRows: ledger.sample.listingRows, issuerClusters: ledger.sample.issuerClusters },
    sourceFiles,
    usFacts,
    ahStatements,
  }
}

function pick (us, names, { unit = 'USD', flow = false } = {}) {
  for (const name of names) {
    const concept = us[name]
    if (!concept) continue
    const rows = (concept.units[unit] ?? []).filter((row) =>
      row.form === '10-K' && row.end === '2025-12-31' && row.filed >= '2026-01-01' &&
      (!flow || row.start === '2025-01-01')).sort((a, b) => a.filed.localeCompare(b.filed))
    if (rows.length) return { name, val: rows[0].val, filed: rows[0].filed, accn: rows[0].accn, label: concept.label }
  }
  return null
}

function usFields (facts) {
  const us = facts['us-gaap'] ?? {}
  const niDirect = pick(us, ['NetIncomeLossAvailableToCommonStockholdersBasic', 'NetIncomeLossAvailableToCommonStockholdersDiluted'], { flow: true })
  const niParent = pick(us, ['NetIncomeLoss'], { flow: true })
  const prefDiv = pick(us, ['DividendsPreferredStockCash', 'PreferredStockDividendsAndOtherAdjustments', 'PreferredStockDividendsIncomeStatementImpact', 'DividendsPreferredStock', 'OtherPreferredStockDividendsAndAdjustments'], { flow: true })
  const prefShares = pick(us, ['PreferredStockSharesOutstanding'], { unit: 'shares' })
  let netIncomeToCommon
  if (niDirect) netIncomeToCommon = { status: 'direct', value: niDirect.val, method: niDirect.name, evidence: niDirect }
  else if (niParent && prefDiv) netIncomeToCommon = { status: 'derived', value: niParent.val - prefDiv.val, method: 'NetIncomeLoss - preferred dividends', evidence: { niParent, prefDiv } }
  else if (niParent && prefShares && Number(prefShares.val) === 0) netIncomeToCommon = { status: 'derived', value: niParent.val, method: 'NetIncomeLoss; preferred shares outstanding reported zero', evidence: { niParent, prefShares } }
  else netIncomeToCommon = { status: 'requires-note', method: niParent ? 'NetIncomeLoss available but preferred attribution needs notes' : 'NetIncomeLoss unavailable', evidence: { niParent, prefDiv, prefShares } }
  const se = pick(us, ['StockholdersEquity'])
  const prefEq = pick(us, ['PreferredStockValue', 'PreferredStockValueOutstanding', 'PreferredStockIncludingAdditionalPaidInCapital', 'PreferredStockIncludingAdditionalPaidInCapitalNetOfDiscount'])
  let preferredEquity
  if (prefEq) preferredEquity = { status: 'direct', value: prefEq.val, method: prefEq.name, evidence: prefEq }
  else if (prefShares && Number(prefShares.val) === 0) preferredEquity = { status: 'derived', value: 0, method: 'preferred shares outstanding reported zero', evidence: prefShares }
  else preferredEquity = { status: 'requires-note', method: 'no preferred carrying-value tag and no zero-shares evidence', evidence: { prefShares } }
  const goodwill = pick(us, ['Goodwill'])
  const intangNet = pick(us, ['IntangibleAssetsNetExcludingGoodwill'])
  const finiteNet = pick(us, ['FiniteLivedIntangibleAssetsNet'])
  const indefinite = pick(us, ['IndefiniteLivedIntangibleAssetsExcludingGoodwill'])
  const otherNet = pick(us, ['OtherIntangibleAssetsNet'])
  const intGross = pick(us, ['IntangibleAssetsGrossExcludingGoodwill'])
  const accum = pick(us, ['FiniteLivedIntangibleAssetsAccumulatedAmortization'])
  let intangibles
  if (intangNet) intangibles = { status: 'direct', value: intangNet.val, method: intangNet.name, evidence: intangNet }
  else if (finiteNet || indefinite || otherNet) {
    const vals = [finiteNet, indefinite, otherNet].filter(Boolean)
    intangibles = { status: 'derived', value: vals.reduce((sum, row) => sum + row.val, 0), method: vals.map((row) => row.name).join('+'), evidence: vals }
  } else if (intGross && accum) intangibles = { status: 'derived', value: intGross.val - accum.val, method: 'IntangibleAssetsGrossExcludingGoodwill - FiniteLivedIntangibleAssetsAccumulatedAmortization', evidence: { intGross, accum } }
  else intangibles = { status: 'requires-note', method: 'no intangibles tag and no explicit zero evidence', evidence: null }
  let commonEquity
  if (se && preferredEquity.status !== 'requires-note') commonEquity = { status: 'derived', value: se.val - preferredEquity.value, method: 'StockholdersEquity - preferred equity', evidence: { se, preferredEquity } }
  else commonEquity = { status: 'requires-note', method: 'StockholdersEquity or preferred equity unavailable', evidence: { se, preferredEquity } }
  const tce = commonEquity.status !== 'requires-note' && goodwill && intangibles.status !== 'requires-note'
    ? { status: 'derived', value: commonEquity.value - goodwill.val - intangibles.value, method: 'parent common equity - goodwill - intangibles', evidence: { commonEquity, goodwill, intangibles } }
    : { status: 'requires-note', method: 'TCE components incomplete', evidence: { commonEquity, goodwill, intangibles } }
  const divCommon = pick(us, ['PaymentsOfDividendsCommonStock'], { flow: true })
  const divTotal = pick(us, ['PaymentsOfDividends'], { flow: true })
  const prefPaid = pick(us, ['PaymentsOfDividendsPreferredStockAndPreferenceStock', 'PaymentsOfDividendsRedeemablePreferredStock'], { flow: true })
  const divDeclared = pick(us, ['DividendsCommonStockCash'], { flow: true })
  let commonDividends
  if (divCommon) commonDividends = { status: 'direct', value: divCommon.val, method: divCommon.name, evidence: divCommon }
  else if (divTotal && prefPaid) commonDividends = { status: 'derived', value: divTotal.val - prefPaid.val, method: 'PaymentsOfDividends - preferred dividends paid', evidence: { divTotal, prefPaid } }
  else if (divTotal && prefShares && Number(prefShares.val) === 0) commonDividends = { status: 'derived', value: divTotal.val, method: 'PaymentsOfDividends; preferred shares outstanding reported zero', evidence: { divTotal, prefShares, divDeclared } }
  else commonDividends = { status: 'requires-note', method: divDeclared ? 'common dividends declared exists but cash paid attribution needs notes' : (divTotal ? 'total dividends exists but preferred split needs notes' : 'no common dividend cash tag'), evidence: { divTotal, prefPaid, divDeclared, prefShares } }
  const repurchase = pick(us, ['PaymentsForRepurchaseOfCommonStock'], { flow: true })
  const stockRepurchased = pick(us, ['StockRepurchasedDuringPeriodValue'], { flow: true })
  const commonRepurchases = repurchase
    ? { status: 'direct', value: repurchase.val, method: repurchase.name, evidence: repurchase }
    : { status: 'requires-note', method: stockRepurchased ? 'StockRepurchasedDuringPeriodValue exists but cash-payment/tax-withholding split needs notes' : 'no common repurchase cash tag', evidence: { stockRepurchased } }
  const issuance = pick(us, ['ProceedsFromIssuanceOfCommonStock'], { flow: true })
  const optionNames = ['ProceedsFromStockOptionsExercised', 'ProceedsFromIssuanceOfSharesUnderIncentiveAndShareBasedCompensationPlans', 'ProceedsFromEmployeeStockPurchasePlans']
  const optionFacts = optionNames.map((name) => pick(us, [name], { flow: true })).filter(Boolean)
  let commonIssuance
  if (issuance && Number(issuance.val) >= 0) commonIssuance = { status: 'direct', value: issuance.val, method: issuance.name, evidence: { issuance, separateOptionFacts: optionFacts } }
  else if (issuance && Number(issuance.val) < 0) commonIssuance = { status: 'requires-note', method: 'ProceedsFromIssuanceOfCommonStock is negative; sign and netting must be reconciled before use', evidence: { issuance, separateOptionFacts: optionFacts } }
  else if (optionFacts.length) commonIssuance = { status: 'derived', value: optionFacts.reduce((sum, row) => sum + Number(row.val), 0), method: 'employee-plan common issuance proceeds: ' + optionFacts.map((row) => row.name).join('+'), evidence: optionFacts }
  else commonIssuance = { status: 'requires-note', method: 'no common issuance or employee-plan issuance cash tag; absence is not treated as zero', evidence: null }
  const fields = { netIncomeToCommon, tangibleCommonEquity: tce, commonDividends, commonRepurchases, commonIssuance }
  const fieldStatus = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.status]))
  return { fieldStatus, fields, manualExtractionRequired: Object.entries(fieldStatus).filter(([, value]) => value === 'requires-note').map(([key]) => key) }
}

function aShareFields (statements) {
  const balance = statements.balance.find((row) => String(row.REPORT_DATE).startsWith('2025-12-31'))
  const profit = statements.profit.find((row) => String(row.REPORT_DATE).startsWith('2025-12-31'))
  const cash = statements.cash.find((row) => String(row.REPORT_DATE).startsWith('2025-12-31'))
  const val = (row, key) => finite(row?.[key]) ? Number(row[key]) : null
  const totalParentEquity = val(balance, 'TOTAL_PARENT_EQUITY')
  const otherEquity = val(balance, 'OTHER_EQUITY_TOOL')
  const goodwill = val(balance, 'GOODWILL')
  const intangibleAssets = val(balance, 'INTANGIBLE_ASSET')
  const tceAvailable = [totalParentEquity, otherEquity, goodwill, intangibleAssets].every((value) => value !== null)
  const tce = tceAvailable ? totalParentEquity - otherEquity - goodwill - intangibleAssets : null
  const parentNetProfit = val(profit, 'PARENT_NETPROFIT')
  const netProfit = val(profit, 'NETPROFIT')
  const otherToolZero = otherEquity === 0
  const netIncomeToCommon = otherToolZero && parentNetProfit !== null
    ? { status: 'direct', value: parentNetProfit, method: 'PARENT_NETPROFIT; other equity instruments zero' }
    : { status: 'requires-note', method: 'PARENT_NETPROFIT available but ordinary-common attribution requires other-equity-instrument distributions from notes', evidence: { parentNetProfit, netProfit, otherEquityTool: otherEquity } }
  const fields = {
    netIncomeToCommon,
    tangibleCommonEquity: tceAvailable ? { status: 'derived', value: tce, method: 'TOTAL_PARENT_EQUITY - OTHER_EQUITY_TOOL - GOODWILL - INTANGIBLE_ASSET', evidence: { totalParentEquity, otherEquityTool: otherEquity, goodwill, intangibleAssets } } : { status: 'requires-note', method: 'one or more TCE components absent in the annual standardized feed', evidence: { totalParentEquity, otherEquityTool: otherEquity, goodwill, intangibleAssets } },
    commonDividends: { status: 'requires-note', method: 'annual feed has ASSIGN_DIVIDEND_PORFIT only (combined dividends/profit/interest distributions); common-cash-dividend split requires annual report/equity statement', evidence: { assignDividendProfit: val(cash, 'ASSIGN_DIVIDEND_PORFIT') } },
    commonRepurchases: { status: 'requires-note', method: 'annual feed lacks a direct cash common-repurchase line; requires annual report/statement of changes in equity', evidence: { treasuryShares: val(balance, 'TREASURY_SHARES') } },
    commonIssuance: { status: 'requires-note', method: 'annual feed lacks a direct common-share-issuance cash line; absence is not treated as zero', evidence: { receiveAddEquity: val(cash, 'RECEIVE_ADD_EQUITY'), shareCapital: val(balance, 'SHARE_CAPITAL') } },
  }
  const fieldStatus = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.status]))
  return { fieldStatus, fields, manualExtractionRequired: Object.entries(fieldStatus).filter(([, value]) => value === 'requires-note').map(([key]) => key), balance, profit, cash }
}

function hkFields (statements) {
  const rowMap = (kind) => {
    const map = new Map()
    for (const row of statements[kind]) map.set(row.STD_ITEM_NAME, row.AMOUNT)
    return map
  }
  const p = rowMap('profit')
  const b = rowMap('balance')
  const c = rowMap('cash')
  const val = (map, key) => map.has(key) && finite(map.get(key)) ? Number(map.get(key)) : null
  const profitAttributable = val(p, '股东应占溢利')
  const perpetualCapitalProfit = val(p, '永久资本证券持有人应占溢利')
  const nciProfit = val(p, '少数股东损益')
  const profitForPeriod = val(p, '除税后溢利')
  const parentEquity = val(b, '归属于母公司股东权益')
  const otherEquity = val(b, '其他权益工具')
  const goodwill = val(b, '商誉')
  const intangibles = val(b, '无形资产')
  const dividendsPaid = val(c, '已付股息(融资)')
  const repurchase = val(c, '回购股份')
  const issuance = val(c, '发行股份')
  const ordinaryReconciles = [profitAttributable, perpetualCapitalProfit, nciProfit, profitForPeriod].every((value) => value !== null) && profitAttributable + perpetualCapitalProfit + nciProfit === profitForPeriod
  const netIncomeToCommon = ordinaryReconciles
    ? { status: 'direct', value: profitAttributable, method: '股东应占溢利 (profit attributable to ordinary shareholders); 除税后溢利 = 股东应占溢利 + 永久资本证券持有人应占溢利 + 少数股东损益', evidence: { profitAttributable, perpetualCapitalProfit, nciProfit, profitForPeriod, identity: 'profitForPeriod = profitAttributable + perpetualCapitalProfit + nciProfit' } }
    : { status: 'requires-note', method: 'profit attribution identity not confirmed in FY2025 feed', evidence: { profitAttributable, perpetualCapitalProfit, nciProfit, profitForPeriod } }
  const tceAvailable = [parentEquity, otherEquity, goodwill, intangibles].every((value) => value !== null)
  const fields = {
    netIncomeToCommon,
    tangibleCommonEquity: tceAvailable ? { status: 'derived', value: parentEquity - otherEquity - goodwill - intangibles, method: '归属于母公司股东权益 - 其他权益工具 - 商誉 - 无形资产', evidence: { parentEquity, otherEquity, goodwill, intangibles } } : { status: 'requires-note', method: 'one or more TCE components absent in the 2025 HK standardized feed; use first-filed 20-F/HK annual report', evidence: { parentEquity, otherEquity, goodwill, intangibles } },
    commonDividends: { status: 'requires-note', method: 'cash flow feed has 已付股息(融资) but no split between common and preferred/other equity; use first-filed annual report', evidence: { dividendsPaid } },
    commonRepurchases: repurchase !== null ? { status: 'direct', value: Math.abs(repurchase), method: '回购股份', evidence: { repurchase } } : { status: 'requires-note', method: 'no common-repurchase feed value', evidence: null },
    commonIssuance: issuance !== null ? { status: 'direct', value: issuance, method: '发行股份', evidence: { issuance } } : { status: 'requires-note', method: 'no common-issuance feed value', evidence: null },
  }
  const fieldStatus = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.status]))
  return { fieldStatus, fields, manualExtractionRequired: Object.entries(fieldStatus).filter(([, value]) => value === 'requires-note').map(([key]) => key) }
}

export function buildSourceAudit (snapshot) {
  const ledger = readJson(LEDGER_PATH)
  if (snapshot?.role !== SOURCE_SNAPSHOT_ROLE) throw Error('Unexpected source snapshot role')
  if (snapshot.period !== 'FY2025' || snapshot.outcomeRead !== false) throw Error('Source audit only accepts the FY2025 pre-entry snapshot')
  if (snapshot.registrationId !== ledger.registrationId) throw Error('Source snapshot registration mismatch')
  const issuers = []
  for (const issuer of ledger.issuers) {
    const symbol = issuer.canonicalSymbol
    if (/^(NYSE|NASDAQ):/.test(symbol)) {
      const facts = snapshot.usFacts?.[symbol]
      if (!facts) throw Error('Missing US snapshot facts for ' + symbol)
      const values = usFields(facts.facts)
      issuers.push({ symbol, name: issuer.name, market: 'US', modelCovered: issuer.modelCovered, source: { provider: 'SEC companyfacts', cik: facts.cik, periodEnd: '2025-12-31' }, ...values })
    } else if (/^(SHSE|SZSE):/.test(symbol)) {
      const statements = snapshot.ahStatements?.[symbol]
      if (!statements) throw Error('Missing A-share snapshot rows for ' + symbol)
      const values = aShareFields(statements)
      issuers.push({ symbol, name: issuer.name, market: 'A-share', modelCovered: issuer.modelCovered, source: { provider: 'Eastmoney annual statements via akshare', periodEnd: '2025-12-31', noticeDate: values.cash?.NOTICE_DATE ?? values.balance?.NOTICE_DATE ?? values.profit?.NOTICE_DATE ?? null }, fieldStatus: values.fieldStatus, fields: values.fields, manualExtractionRequired: values.manualExtractionRequired })
    } else if (symbol === 'HKSE:00005') {
      const statements = snapshot.ahStatements?.[symbol]
      if (!statements) throw Error('Missing HK snapshot rows for ' + symbol)
      const values = hkFields(statements)
      issuers.push({ symbol, name: issuer.name, market: 'HK', modelCovered: issuer.modelCovered, source: { provider: 'Eastmoney annual statements via akshare', periodEnd: '2025-12-31' }, ...values })
    } else {
      throw Error('Unexpected canonical issuer ' + symbol)
    }
  }
  const summary = { period: 'FY2025', issuers: issuers.length, byMarket: {}, totals: {} }
  for (const market of MARKETS) {
    const group = issuers.filter((issuer) => issuer.market === market)
    const counts = {}
    for (const key of FIELD_KEYS) {
      const count = { direct: 0, derived: 0, 'requires-note': 0 }
      for (const issuer of group) count[issuer.fieldStatus[key]] += 1
      counts[key] = count
    }
    summary.byMarket[market] = { issuers: group.length, counts, allFiveAvailable: group.filter((issuer) => issuer.manualExtractionRequired.length === 0).map((issuer) => issuer.symbol) }
  }
  for (const key of FIELD_KEYS) {
    const count = { direct: 0, derived: 0, 'requires-note': 0 }
    for (const issuer of issuers) count[issuer.fieldStatus[key]] += 1
    summary.totals[key] = count
  }
  summary.allFiveAvailable = issuers.filter((issuer) => issuer.manualExtractionRequired.length === 0).map((issuer) => issuer.symbol)
  summary.manualExtractionRequired = issuers.filter((issuer) => issuer.manualExtractionRequired.length > 0).length
  return {
    schemaVersion: 1,
    role: SOURCE_AUDIT_ROLE,
    auditDate: SOURCE_AUDIT_DATE,
    period: 'FY2025',
    purpose: 'Pre-entry source-feed availability audit for the frozen bank residual-income validation. FY2025 only; no outcome window data read.',
    outcomeRead: false,
    registrationId: ledger.registrationId,
    scope: { listings: ledger.sample.listingRows, issuerClusters: ledger.sample.issuerClusters, primaryIssuers: issuers.length, modelCoveredIssuers: ledger.sample.modelCoveredIssuers, canonical: 'issuer cluster; A-share row canonical for the five A/H dual-listed banks; HSBC is HK-only' },
    sourceSnapshot: {
      file: SOURCE_SNAPSHOT_PATH,
      contentSha256: sourceSnapshotContentSha256(snapshot),
      rawFiles: snapshot.sourceFiles.length,
      rawFilesDigestSha256: sourceFilesDigest(snapshot.sourceFiles),
      period: snapshot.period,
      outcomeRead: snapshot.outcomeRead,
    },
    method: {
      US: 'SEC companyfacts first-filed FY2025 10-K facts; chosen earliest filed 10-K fact for period 2025-12-31; direct tags and explicit fallback derivations recorded per field.',
      AShare: 'akshare/Eastmoney annual balance sheet, income statement and cash-flow statement for FY2025; fields/line items recorded; not yet reconciled to exchange first-filed PDFs.',
      HK: 'akshare/Eastmoney annual statements for HKSE:00005 FY2025; 2025 feed is partial; first-filed 20-F/HK annual report reconciliation required.',
      warning: 'Feed availability is not the same as final outcome coverage. Fields marked requires-note are expected in first-filed annual reports/notes but need manual extraction and source verification before scoring.',
    },
    limitations: [
      'This is an FY2025 pre-entry source availability audit, not a validation result.',
      'No FY2027-FY2029 outcomes were requested, fetched, or scored.',
      'Standardized feeds may omit zero-balance or differently tagged line items; requires-note is intentionally conservative.',
      'A-share/HK feeds are convenience sources; the frozen protocol requires first-filed annual reports and provenance.',
    ],
    summary,
    issuers,
  }
}

export function writeSourceSnapshot ({ rawDir = DEFAULT_RAW_DIR } = {}) {
  const snapshot = buildSourceSnapshotFromRaw({ rawDir })
  const text = jsonText(snapshot)
  const target = resolve(ROOT, SOURCE_SNAPSHOT_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, gzipSync(Buffer.from(text), { level: 9 }))
  renameSync(temporary, target)
  return snapshot
}

export function writeSourceAudit () {
  const snapshot = readSourceSnapshot()
  const audit = buildSourceAudit(snapshot)
  const text = jsonText(audit)
  const target = resolve(ROOT, SOURCE_AUDIT_PATH)
  mkdirSync(dirname(target), { recursive: true })
  const temporary = target + '.tmp'
  writeFileSync(temporary, text)
  renameSync(temporary, target)
  return audit
}

export function checkSourceAudit ({ verifyRaw = false, rawDir = DEFAULT_RAW_DIR } = {}) {
  const issues = []
  const snapshot = readSourceSnapshot()
  const auditText = readText(SOURCE_AUDIT_PATH)
  const audit = JSON.parse(auditText)
  let expected
  try {
    expected = buildSourceAudit(snapshot)
    if (jsonText(expected) !== auditText) issues.push('source audit differs from deterministic rebuild from the committed snapshot')
  } catch (error) {
    issues.push('source audit rebuild failed: ' + error.message)
  }
  if (snapshot.role !== SOURCE_SNAPSHOT_ROLE || snapshot.period !== 'FY2025' || snapshot.outcomeRead !== false) issues.push('source snapshot role/period/outcomeRead is not FY2025 pre-entry')
  if (snapshot.sourceFiles?.some((row) => !/^[0-9a-f]{64}$/.test(row.sha256 ?? ''))) issues.push('source snapshot contains an invalid raw-file SHA-256')
  if (verifyRaw) {
    const basename = verifyRaw === true ? rawDir : verifyRaw
    try {
      const rebuilt = buildSourceSnapshotFromRaw({ rawDir: basename })
      if (canonicalJson(rebuilt) !== canonicalJson(snapshot)) issues.push('committed source snapshot differs from the raw-source rebuild')
      for (const row of snapshot.sourceFiles ?? []) {
        const file = resolve(ROOT, basename, row.file)
        if (!existsSync(file)) { issues.push('missing raw source file ' + row.file); continue }
        const bytes = readFileSync(file)
        if (sha256(bytes) !== row.sha256 || bytes.length !== row.bytes) issues.push('raw source changed: ' + row.file)
      }
    } catch (error) {
      issues.push('raw-source verification failed: ' + error.message)
    }
  }
  return { ok: issues.length === 0, issues, audit, snapshot }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith('v4-bank-residual-income-source-audit.mjs')) {
  const args = process.argv.slice(2)
  const rawDirIndex = args.indexOf('--raw-dir')
  const rawDir = rawDirIndex >= 0 ? args[rawDirIndex + 1] : DEFAULT_RAW_DIR
  if (args.includes('--prepare')) {
    const snapshot = writeSourceSnapshot({ rawDir })
    process.stdout.write(JSON.stringify({ prepared: true, file: SOURCE_SNAPSHOT_PATH, rawFiles: snapshot.sourceFiles.length, contentSha256: sourceSnapshotContentSha256(snapshot), rawFilesDigestSha256: sourceFilesDigest(snapshot.sourceFiles), issuerClusters: snapshot.scope.issuerClusters }, null, 2) + '\n')
  } else if (args.includes('--write')) {
    const audit = writeSourceAudit()
    process.stdout.write(JSON.stringify({ written: true, file: SOURCE_AUDIT_PATH, issuers: audit.issuers.length, manualExtractionRequired: audit.summary.manualExtractionRequired, sourceSnapshot: audit.sourceSnapshot }, null, 2) + '\n')
  } else if (args.includes('--check')) {
    const result = checkSourceAudit({ verifyRaw: args.includes('--verify-raw'), rawDir })
    process.stdout.write(JSON.stringify({ ok: result.ok, issues: result.issues, file: SOURCE_AUDIT_PATH, issuers: result.audit.issuers.length, manualExtractionRequired: result.audit.summary.manualExtractionRequired, sourceSnapshot: result.audit.sourceSnapshot }, null, 2) + '\n')
    if (!result.ok) process.exitCode = 1
  } else {
    process.stderr.write('Usage: v4-bank-residual-income-source-audit.mjs [--prepare|--write|--check] [--raw-dir <dir>] [--verify-raw]\n')
    process.exitCode = 1
  }
}
