// B2 candidate: a source-aware bridge from reported equity to parent common
// equity and per-share book. It is deliberately not imported by the hashed v4
// policy modules; activating it requires a new policy version and review.

const isNum = (value) => typeof value === 'number' && Number.isFinite(value)
const positive = (value) => isNum(value) && value > 0
const round4 = (value) => isNum(value) ? Math.round(value * 10000) / 10000 : null
const nearly = (left, right, tolerance) => isNum(left) && isNum(right) && Math.abs(left - right) <= tolerance

function componentValue (component) {
  if (component == null) return { status: 'missing', value: null, source: null, scope: null }
  if (typeof component === 'number') return { status: 'reported', value: component, source: null, scope: null }
  const value = isNum(component.value) ? component.value : null
  return { ...component, status: component.status || (value === null ? 'missing' : 'reported'), value }
}
const absentOrZero = (component) => component.status === 'reported-zero' || component.status === 'reported-absent'

function shareBasis (shares) {
  if (!shares || !Array.isArray(shares.classes) || !shares.classes.length) return { status: 'missing', count: null, asOf: null, classes: [], economicRights: [] }
  const classes = shares.classes.map((item) => ({ name: item.name || null, shares: isNum(item.shares) ? item.shares : null, economicRights: item.economicRights || null, source: item.source || null }))
  const common = classes.filter((item) => item.economicRights === 'common' && item.shares > 0)
  const unclassified = classes.filter((item) => !item.economicRights)
  const unsupported = classes.filter((item) => item.economicRights && item.economicRights !== 'common' && item.economicRights !== 'preferred')
  const invalidCommon = classes.filter((item) => item.economicRights === 'common' && !(item.shares > 0))
  const preferred = classes.filter((item) => item.economicRights === 'preferred')
  const asOf = shares.asOf || null
  const base = { asOf, periodEnd: shares.periodEnd || null, classes, excludedPreferredClasses: preferred.map((item) => item.name), basis: shares.basis || 'unknown', source: shares.source || null }
  if (unclassified.length || unsupported.length) return { ...base, status: 'rights-unverified', count: null, economicRights: [...unclassified, ...unsupported].map((item) => item.name || item.economicRights) }
  if (invalidCommon.length) return { ...base, status: 'invalid', count: null, invalidClasses: invalidCommon.map((item) => item.name || 'common') }
  if (!common.length) return { ...base, status: 'missing', count: null }
  const sourceTotal = common.reduce((sum, item) => sum + item.shares, 0)
  let count = sourceTotal
  let split = null
  if (shares.split) {
    const factor = Number(shares.split.factor)
    if (!(Number.isFinite(factor) && factor > 0) || !shares.split.shareCountBasis) return { ...base, status: 'split-basis-unverified', count: null }
    if (shares.split.shareCountBasis === 'pre-split') { count = sourceTotal * factor; split = { factor, applied: true, sourceShares: sourceTotal, adjustedShares: count, recordDate: shares.split.recordDate || null, effectiveDate: shares.split.effectiveDate || null } }
    else if (shares.split.shareCountBasis === 'post-split') { split = { factor, applied: false, sourceShares: sourceTotal, adjustedShares: count, recordDate: shares.split.recordDate || null, effectiveDate: shares.split.effectiveDate || null } }
    else return { ...base, status: 'split-basis-unverified', count: null }
  }
  if (shares.basis === 'weighted-average' || shares.basis === 'diluted-weighted-average') return { ...base, status: 'not-outstanding', count: null, split }
  if (!['period-end-outstanding', 'cover-date-outstanding'].includes(shares.basis)) return { ...base, status: 'basis-unverified', count: null, split }
  const periodMatched = Boolean(asOf && shares.periodEnd && asOf === shares.periodEnd)
  const dateAfterPeriodEnd = Boolean(asOf && shares.periodEnd && asOf > shares.periodEnd)
  const dateBeforePeriodEnd = Boolean(asOf && shares.periodEnd && asOf < shares.periodEnd)
  return {
    ...base, status: shares.exact === false ? 'not-exact' : dateBeforePeriodEnd ? 'not-current' : 'exact',
    count, sourceCount: sourceTotal, split, periodMatched, dateAfterPeriodEnd, dateBeforePeriodEnd,
  }
}

/**
 * Build a bridge from already sourced component evidence. Values are in the
 * reporting currency's base units; shares are in shares. This function never
 * silently turns a missing disclosure into zero.
 */
export function buildEquityBridge (input = {}) {
  const periodEnd = input.periodEnd || null
  const parent = componentValue(input.parentEquity)
  const total = componentValue(input.totalEquity)
  const nci = componentValue(input.noncontrollingInterest)
  const preferred = componentValue(input.preferredStock)
  const goodwill = componentValue(input.goodwill)
  const intangibles = componentValue(input.intangibles)
  const redeemableNci = componentValue(input.redeemableNoncontrollingInterest)
  const temporary = componentValue(input.temporaryEquity)
  const shares = shareBasis(input.shares ? { ...input.shares, periodEnd: input.shares.periodEnd || periodEnd } : input.shares)
  const reasons = []
  const factIssues = Array.isArray(input.factIssues) ? input.factIssues : []
  reasons.push(...factIssues)
  const sources = { parentEquity: parent.source || null, totalEquity: total.source || null, nci: nci.source || null, preferredStock: preferred.source || null, goodwill: goodwill.source || null, intangibles: intangibles.source || null, shares: shares.source || null }
  const unitIssues = []
  for (const [name, component] of [['parentEquity', parent], ['totalEquity', total], ['noncontrollingInterest', nci], ['preferredStock', preferred], ['goodwill', goodwill], ['intangibles', intangibles], ['redeemableNoncontrollingInterest', redeemableNci], ['temporaryEquity', temporary]]) {
    if (component.status !== 'missing' && component.unit && input.currency && component.unit !== input.currency) unitIssues.push({ component: name, unit: component.unit, expected: input.currency })
  }
  if (unitIssues.length) reasons.push('COMPONENT_UNIT_MISMATCH')
  const negativeEquity = [['parentEquity', parent], ['totalEquity', total], ['noncontrollingInterest', nci], ['preferredStock', preferred], ['goodwill', goodwill], ['intangibles', intangibles]].filter(([, component]) => component.status !== 'missing' && isNum(component.value) && component.value < 0)
  if (negativeEquity.length) reasons.push('NEGATIVE_EQUITY_COMPONENT')
  // Parent equity: direct is preferred. Only an explicit same-period total and
  // NCI can derive it; absent NCI is not assumed zero.
  let parentEquity = null
  let parentBasis = null
  if (parent.status !== 'missing' && positive(parent.value)) { parentEquity = parent.value; parentBasis = 'reported-parent-equity' }
  else if (parent.status === 'missing' && total.status !== 'missing' && positive(total.value) && nci.status !== 'missing' && isNum(nci.value) && nci.value >= 0) {
    parentEquity = total.value - nci.value; parentBasis = 'derived-total-less-nci'
    reasons.push('PARENT_EQUITY_DERIVED_FROM_TOTAL_AND_NCI')
  } else {
    reasons.push('PARENT_EQUITY_UNAVAILABLE')
  }
  if (!(parentEquity > 0)) parentEquity = null
  let reconciliation = null
  if (parentEquity !== null && total.status !== 'missing' && isNum(total.value) && nci.status !== 'missing' && isNum(nci.value)) {
    const difference = round4(total.value - parentEquity - nci.value)
    reconciliation = { totalEquity: total.value, parentEquity, noncontrollingInterest: nci.value, difference, status: nearly(difference, 0, 0.01) ? 'reconciled' : 'mismatch' }
    if (reconciliation.status === 'mismatch') reasons.push('PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH')
  }
  // Preferred stock and other prior claims are subtracted only from direct
  // parent equity. Missing evidence is not zero.
  let preferredValue = null
  if (preferred.status === 'reported' && isNum(preferred.value) && preferred.value < 0) reasons.push('PREFERRED_EQUITY_NEGATIVE')
  else if (preferred.status === 'reported' || preferred.status === 'reported-zero' || preferred.status === 'reported-absent') {
    preferredValue = preferred.value
  } else reasons.push('PREFERRED_EQUITY_EVIDENCE_MISSING')
  const parentCommonEquity = parentEquity !== null && preferredValue !== null ? parentEquity - preferredValue : null
  if (parentCommonEquity !== null && !(parentCommonEquity > 0)) {
    reasons.push('PARENT_COMMON_EQUITY_NON_POSITIVE')
  }
  // Temporary/mezzanine equity must be placed before it can be treated as a
  // deduction or as outside parent equity.
  let otherClaimsStatus = 'none'
  for (const [name, component] of [['redeemableNoncontrollingInterest', redeemableNci], ['temporaryEquity', temporary]]) {
    const value = component.value
    if (component.status !== 'missing' && isNum(value) && value !== 0) {
      if (component.placement === 'outside-parent-equity' || component.placement === 'included-in-parent-equity') {
        otherClaimsStatus = 'placed'
        reasons.push(name.toUpperCase() + '_CLAIM_PLACEMENT_RECORDED')
      } else { otherClaimsStatus = 'unplaced'; reasons.push(name.toUpperCase() + '_CLAIM_PLACEMENT_UNVERIFIED') }
    }
  }
  // Goodwill and intangibles must be in parent scope or have an explicit NCI
  // allocation. Consolidated-only amounts with unknown allocation stay pending.
  let goodwillDeduction = null
  let intangiblesDeduction = null
  if (absentOrZero(goodwill)) goodwillDeduction = 0
  else if (goodwill.status === 'reported' && isNum(goodwill.value) && goodwill.value >= 0) {
    if (goodwill.scope === 'parent' || nci.status === 'reported-zero' || nci.status === 'reported-absent') goodwillDeduction = goodwill.value
    else if (isNum(input.nciShareOfGoodwill)) goodwillDeduction = goodwill.value - input.nciShareOfGoodwill
    else reasons.push('GOODWILL_NCI_ALLOCATION_UNVERIFIED')
  } else reasons.push('GOODWILL_EVIDENCE_MISSING')
  if (absentOrZero(intangibles)) intangiblesDeduction = 0
  else if (intangibles.status === 'reported' && isNum(intangibles.value) && intangibles.value >= 0) {
    if (intangibles.scope === 'parent' || nci.status === 'reported-zero' || nci.status === 'reported-absent') intangiblesDeduction = intangibles.value
    else if (isNum(input.nciShareOfIntangibles)) intangiblesDeduction = intangibles.value - input.nciShareOfIntangibles
    else reasons.push('INTANGIBLES_NCI_ALLOCATION_UNVERIFIED')
  } else reasons.push('INTANGIBLES_EVIDENCE_MISSING')
  const tangibleReady = parentCommonEquity !== null && goodwillDeduction !== null && intangiblesDeduction !== null
  const parentTangibleCommonEquity = tangibleReady ? parentCommonEquity - goodwillDeduction - intangiblesDeduction : null
  const tangibleStatus = tangibleReady ? (parentTangibleCommonEquity > 0 ? 'complete' : 'non-positive') : 'pending-source-scope'
  if (parentTangibleCommonEquity !== null && !(parentTangibleCommonEquity > 0)) reasons.push('PARENT_TANGIBLE_COMMON_EQUITY_NON_POSITIVE')
  const bookPerShare = parentCommonEquity !== null && shares.count ? parentCommonEquity / shares.count : null
  const tangiblePerShare = parentTangibleCommonEquity !== null && shares.count ? parentTangibleCommonEquity / shares.count : null
  const shareDateAfterPeriodEnd = Boolean(shares.dateAfterPeriodEnd)
  let tangibleRange = null
  if (parentCommonEquity !== null && shares.count && !tangibleReady && intangibles.status === 'reported' && isNum(intangibles.value) && intangibles.scope !== 'parent' && (goodwill.status === 'reported-absent' || goodwill.status === 'reported-zero' || goodwill.status === 'missing')) {
    const low = parentCommonEquity - intangibles.value - (goodwillDeduction ?? 0)
    tangibleRange = { lowPerShare: round4(low / shares.count), highPerShare: round4(parentCommonEquity / shares.count), basis: 'parent share of consolidated intangibles lies between zero and the disclosed total; diagnostic bound only' }
  }
  const bookReady = parentCommonEquity !== null && shares.status === 'exact' && shares.count > 0
  const eps = input.eps ? (() => {
    const commonNetIncome = isNum(input.eps.commonNetIncome) ? input.eps.commonNetIncome : null
    const reportedDilutedNetIncome = isNum(input.eps.commonNetIncomeDiluted) ? input.eps.commonNetIncomeDiluted : null
    const basicShares = isNum(input.eps.weightedAverageBasicShares) ? input.eps.weightedAverageBasicShares : null
    const dilutedShares = isNum(input.eps.weightedAverageDilutedShares) ? input.eps.weightedAverageDilutedShares : null
    const reportedBasic = isNum(input.eps.reportedBasicEps) ? input.eps.reportedBasicEps : null
    const reported = isNum(input.eps.reportedDilutedEps) ? input.eps.reportedDilutedEps : null
    const check = (numerator, denominator, reportedValue) => {
      if (numerator === null || !(denominator > 0) || reportedValue === null) return { status: 'incomplete', numerator, denominator, reported: reportedValue, calculated: null, difference: null, tolerance: null }
      const calculated = numerator / denominator
      const tolerance = Math.max(0.015, Math.abs(reportedValue) * 0.005)
      const difference = Math.abs(calculated - reportedValue)
      return { status: difference <= tolerance ? 'reconciled' : 'mismatch', numerator, denominator, reported: reportedValue, calculated: round4(calculated), calculatedRaw: calculated, difference: round4(difference), tolerance: round4(tolerance) }
    }
    const participatingShareAllocation = isNum(input.eps.participatingShareAllocation) && input.eps.participatingShareAllocation >= 0 ? input.eps.participatingShareAllocation : null
    const basicNumerator = participatingShareAllocation !== null && commonNetIncome !== null ? commonNetIncome - participatingShareAllocation : commonNetIncome
    const dilutedNumerator = reportedDilutedNetIncome !== null ? reportedDilutedNetIncome : commonNetIncome
    const dilutedAllocatedNumerator = participatingShareAllocation !== null && dilutedNumerator !== null ? dilutedNumerator - participatingShareAllocation : dilutedNumerator
    const basic = check(basicNumerator, basicShares, reportedBasic)
    const diluted = check(dilutedAllocatedNumerator, dilutedShares, reported)
    const completed = [basic, diluted].filter((item) => item.status !== 'incomplete')
    const epsFactConflict = factIssues.some((issue) => issue.startsWith('FACT_CONFLICT:EarningsPerShare') || issue.startsWith('FACT_CONFLICT:WeightedAverage') || issue.startsWith('FACT_CONFLICT:NetIncomeLossAvailableToCommon'))
    const status = epsFactConflict ? 'conflict' : completed.length === 0 ? 'incomplete' : completed.some((item) => item.status === 'mismatch') ? 'mismatch' : 'reconciled'
    const allocationFields = participatingShareAllocation !== null ? { participatingShareAllocation, commonNetIncomeAllocated: basicNumerator, commonNetIncomeDilutedAllocated: dilutedAllocatedNumerator } : {}
    return { commonNetIncome, commonNetIncomeDiluted: dilutedNumerator, ...allocationFields, dilutedNumeratorSource: reportedDilutedNetIncome !== null ? 'reported-diluted' : 'basic-fallback', weightedAverageBasicShares: basicShares, weightedAverageDilutedShares: dilutedShares, reportedBasicEps: reportedBasic, reportedDilutedEps: reported, calculatedBasicEps: basic.calculated, calculatedDilutedEps: diluted.calculated, checks: { basic, diluted }, epsFactConflict, status }
  })() : null
  if (!eps) reasons.push('EPS_EVIDENCE_MISSING')
  else if (eps.status === 'mismatch') reasons.push('EPS_DILUTED_RECONCILIATION_MISMATCH')
  else if (eps.status === 'incomplete') reasons.push('EPS_DILUTED_RECONCILIATION_INCOMPLETE')
  const pointEstimateReady = bookReady && tangibleStatus === 'complete' && !shareDateAfterPeriodEnd && otherClaimsStatus !== 'unplaced' && unitIssues.length === 0 && negativeEquity.length === 0 && factIssues.length === 0 && eps?.status === 'reconciled' && (reconciliation ? reconciliation.status === 'reconciled' : true)
  return {
    schemaVersion: 1, scope: 'parent-common-stockholders', reviewStatus: 'candidate-shadow', periodEnd, decisionDate: input.decisionDate || null, currency: input.currency || null, issuer: input.issuer || null, symbol: input.symbol || null, cik: input.cik || null,
    status: !bookReady ? 'incomplete' : tangibleStatus === 'complete' ? (shareDateAfterPeriodEnd ? 'complete-with-date-disclosure' : 'complete') : 'book-complete-tangible-pending',
    bookStatus: bookReady ? (shareDateAfterPeriodEnd ? 'complete-with-date-disclosure' : 'complete') : 'incomplete',
    tangibleStatus,
    pointEstimateReady,
    parentEquity, parentEquityBasis: parentBasis, totalEquity: isNum(total.value) ? total.value : null, noncontrollingInterest: isNum(nci.value) ? nci.value : null, preferredStock: preferredValue,
    parentCommonEquity, parentCommonBookPerShare: round4(bookPerShare), parentCommonBookPerShareRaw: bookPerShare, parentTangibleCommonEquity, parentTangibleBookPerShare: round4(tangiblePerShare), parentTangibleBookPerShareRaw: tangiblePerShare,
    formulas: { parentCommonEquity: parentEquity !== null && preferredValue !== null ? 'parentEquity - preferredStock' : null, reconciliation: 'totalEquity - parentEquity - noncontrollingInterest', parentTangibleCommonEquity: tangibleReady ? 'parentCommonEquity - goodwillDeduction - intangiblesDeduction' : null, parentCommonBookPerShare: bookPerShare !== null ? 'parentCommonEquity / shares.count' : null, parentTangibleBookPerShare: tangiblePerShare !== null ? 'parentTangibleCommonEquity / shares.count' : null },
    intangibleDeduction: intangiblesDeduction, goodwillDeduction, otherClaimsStatus, unitIssues, factIssues,
    reconciliation, shares: { ...shares, count: shares.count, dateAfterPeriodEnd: shareDateAfterPeriodEnd }, tangibleRange, eps, reasons: [...new Set(reasons)], sources,
  }
}

export function equityBridgeFromFacts (facts, options = {}) {
  if (!facts || typeof facts !== 'object' || !facts.facts) throw new TypeError('equityBridgeFromFacts requires a companyfacts object')
  const decisionDate = options.decisionDate || null
  if (!decisionDate) throw new TypeError('equityBridgeFromFacts requires decisionDate')
  const unit = options.currency || 'USD'
  const taxonomy = options.taxonomy || 'us-gaap'
  const forms = new Set(['10-K', '10-K/A', '20-F', '20-F/A', '40-F', '40-F/A'])
  const days = (row) => row.start && row.end ? Math.round((Date.parse(row.end) - Date.parse(row.start)) / 86400000) : null
  const rowsOf = (concept, tax = taxonomy, unitName = unit, annualFlow = false) => {
    const tag = (facts.facts?.[tax] || {})[concept]
    const units = tag?.units || {}
    return (units[unitName] || []).filter((row) => forms.has(row.form) && row.end && row.filed && row.filed <= decisionDate && row.val !== undefined && (!annualFlow || (days(row) !== null && days(row) >= 300 && days(row) <= 400)))
  }
  const latestPeriod = (concepts, tax = taxonomy, unitName = unit) => {
    const rows = concepts.flatMap((concept) => rowsOf(concept, tax, unitName))
    const ends = rows.map((row) => row.end).filter(Boolean).sort()
    return ends.at(-1) || null
  }
  const periodEnd = options.periodEnd || latestPeriod(['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'])
  if (!periodEnd) return buildEquityBridge({ ...options, decisionDate, periodEnd: null, reasons: ['NO_ANNUAL_PERIOD'] })
  const factIssues = []
  const pick = (concepts, { tax = taxonomy, unitName = unit, onlyFirstFiled = options.selection !== 'latest-filed', annualFlow = false } = {}) => {
    for (const concept of concepts) {
      const rows = rowsOf(concept, tax, unitName, annualFlow).filter((row) => row.end === periodEnd)
      if (!rows.length) continue
      const sorted = rows.sort((a, b) => String(a.filed).localeCompare(String(b.filed)) || String(a.accn).localeCompare(String(b.accn)))
      const firstFiled = sorted[0]
      const selectedFiledAt = onlyFirstFiled ? firstFiled.filed : sorted.at(-1).filed
      const selected = sorted.filter((row) => row.filed === selectedFiledAt)
      if (new Set(selected.map((row) => row.val)).size > 1) {
        factIssues.push('FACT_CONFLICT:' + concept + ':' + periodEnd)
        return null
      }
      return { ...selected[0], tag: concept, taxonomy: tax, unit: unitName, firstFiledAt: firstFiled.filed, latestFiledAt: sorted.at(-1).filed, selection: onlyFirstFiled ? 'first-filed' : 'latest-filed' }
    }
    return null
  }
  const fact = (concepts, settings) => pick(concepts, settings)
  const evidenceOf = (row) => row ? { value: row.val, periodEnd: row.end, filedAt: row.filed, accession: row.accn, form: row.form, tag: row.tag || row.concept || null, unit: row.unit || unit, source: { type: 'sec-filing', form: row.form, periodEnd: row.end, filedAt: row.filed, accession: row.accn, tag: row.tag || row.concept || null, unit: row.unit || unit, url: options.sourceUrl ? options.sourceUrl(row) : null } } : null
  const parent = fact(['StockholdersEquity'])
  const total = fact(['StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'])
  const nci = fact(['MinorityInterest'])
  const preferred = fact(['PreferredStockValue'])
  const goodwill = fact(['Goodwill'])
  const intangibles = fact(['IntangibleAssetsNetExcludingGoodwill', 'FiniteLivedIntangibleAssetsNet'])
  const redeemable = fact(['RedeemableNoncontrollingInterestEquityCarryingAmount'])
  const temporary = fact(['TemporaryEquityCarryingAmountAttributableToParent'])
  const netIncome = fact(['NetIncomeLossAvailableToCommonStockholdersBasic'], { annualFlow: true })
  const netIncomeDiluted = fact(['NetIncomeLossAvailableToCommonStockholdersDiluted'], { annualFlow: true })
  const basicShares = fact(['WeightedAverageNumberOfSharesOutstandingBasic'], { unitName: 'shares', annualFlow: true })
  const dilutedShares = fact(['WeightedAverageNumberOfDilutedSharesOutstanding'], { unitName: 'shares', annualFlow: true })
  const basicEps = fact(['EarningsPerShareBasic'], { unitName: 'USD/shares', annualFlow: true })
  const dilutedEps = fact(['EarningsPerShareDiluted'], { unitName: 'USD/shares', annualFlow: true })
  const financialFiling = parent || total
  const sameFiling = (row) => financialFiling?.accn ? row.accn === financialFiling.accn : (financialFiling?.filed && row.filed === financialFiling.filed && row.form === financialFiling.form)
  const shareRows = rowsOf('CommonStockSharesOutstanding', taxonomy, 'shares').filter((row) => row.end === periodEnd && sameFiling(row))
  let periodShare = null
  if (shareRows.length && new Set(shareRows.map((row) => row.val)).size > 1) factIssues.push('FACT_CONFLICT:CommonStockSharesOutstanding:' + periodEnd)
  else if (shareRows.length) periodShare = shareRows.sort((a, b) => String(a.filed).localeCompare(String(b.filed)))[0]
  const coverRows = (facts.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares || []).filter((row) => row.end <= decisionDate && row.filed <= decisionDate && sameFiling(row))
  const coverSorted = coverRows.sort((a, b) => String(a.end).localeCompare(String(b.end)) || String(a.filed).localeCompare(String(b.filed)))
  const latestCoverDate = coverSorted.at(-1)?.end || null
  const latestCoverRows = latestCoverDate ? coverSorted.filter((row) => row.end === latestCoverDate) : []
  let cover = null
  if (latestCoverRows.length && new Set(latestCoverRows.map((row) => row.val)).size > 1) factIssues.push('FACT_CONFLICT:EntityCommonStockSharesOutstanding:' + latestCoverDate)
  else if (latestCoverRows.length) cover = latestCoverRows.at(-1)
  const suppliedShares = options.shareEvidence || null
  const shareEvidence = suppliedShares || (periodShare ? { classes: [{ name: 'common', shares: periodShare.val, economicRights: 'common' }], basis: 'period-end-outstanding', asOf: periodShare.end, periodEnd, exact: true, source: { accession: periodShare.accn, filedAt: periodShare.filed, form: periodShare.form } } : cover ? { classes: [{ name: 'common', shares: cover.val, economicRights: 'common' }], basis: 'cover-date-outstanding', asOf: cover.end, periodEnd, exact: true, source: { accession: cover.accn, filedAt: cover.filed, form: cover.form } } : null)
  const override = (key) => options.components?.[key] ?? null
  const sourceOverrides = options.sourceOverrides === true
  const preferredComponent = override('preferredStock') || (preferred ? evidenceOf(preferred) : { status: 'missing' })
  const goodwillComponent = override('goodwill') || (goodwill ? evidenceOf(goodwill) : { status: 'missing' })
  const intangiblesComponent = override('intangibles') || (intangibles ? evidenceOf(intangibles) : { status: 'missing' })
  const parentComponent = (sourceOverrides && override('parentEquity')) || (parent ? evidenceOf(parent) : null)
  const totalComponent = (sourceOverrides && override('totalEquity')) || (total ? evidenceOf(total) : null)
  const nciComponent = (sourceOverrides && override('noncontrollingInterest')) || (nci ? evidenceOf(nci) : (override('noncontrollingInterest') || null))
  const redeemableComponent = (sourceOverrides && override('redeemableNoncontrollingInterest')) || (redeemable ? evidenceOf(redeemable) : null)
  const temporaryComponent = (sourceOverrides && override('temporaryEquity')) || (temporary ? evidenceOf(temporary) : null)
  const epsFacts = (netIncome || netIncomeDiluted || basicShares || dilutedShares || basicEps || dilutedEps) ? { commonNetIncome: netIncome?.val ?? null, commonNetIncomeDiluted: netIncomeDiluted?.val ?? null, weightedAverageBasicShares: basicShares?.val ?? null, weightedAverageDilutedShares: dilutedShares?.val ?? null, reportedBasicEps: basicEps?.val ?? null, reportedDilutedEps: dilutedEps?.val ?? null, source: { netIncome: evidenceOf(netIncome), netIncomeDiluted: evidenceOf(netIncomeDiluted), basicShares: evidenceOf(basicShares), basicEps: evidenceOf(basicEps), dilutedShares: evidenceOf(dilutedShares), dilutedEps: evidenceOf(dilutedEps) } } : null
  const epsEvidence = sourceOverrides && options.epsEvidence && typeof options.epsEvidence === 'object' ? options.epsEvidence : null
  const eps = epsFacts ? (epsEvidence ? { ...epsFacts, ...epsEvidence } : epsFacts) : epsEvidence
  const input = {
    ...options, symbol: options.symbol || null, issuer: options.issuer || null, cik: options.cik || null, currency: unit, decisionDate, periodEnd,
    parentEquity: parentComponent, totalEquity: totalComponent,
    noncontrollingInterest: nciComponent,
    preferredStock: preferredComponent, goodwill: goodwillComponent, intangibles: intangiblesComponent,
    redeemableNoncontrollingInterest: redeemableComponent,
    temporaryEquity: temporaryComponent,
    shares: shareEvidence, factIssues,
    eps,
  }
  const bridge = buildEquityBridge(input)
  return { ...bridge, facts: { periodEnd, parentEquity: evidenceOf(parent), totalEquity: evidenceOf(total), nci: evidenceOf(nci), preferredStock: evidenceOf(preferred), goodwill: evidenceOf(goodwill), intangibles: evidenceOf(intangibles), shares: shareEvidence, netIncome: evidenceOf(netIncome), netIncomeDiluted: evidenceOf(netIncomeDiluted), basicShares: evidenceOf(basicShares), basicEps: evidenceOf(basicEps), dilutedShares: evidenceOf(dilutedShares), dilutedEps: evidenceOf(dilutedEps) }, factIssues }
}

export { positive, round4 }
