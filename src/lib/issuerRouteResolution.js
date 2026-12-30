// B1 candidate resolver. It is intentionally separate from the hashed v4
// routeEvidence() implementation so the existing published policy and its
// historical evidence remain reproducible until a new policy version is
// reviewed and activated.
import { ISSUER_ROUTE_EVIDENCE, issuerRouteEvidence } from '../config/issuerRouteEvidence.js'

export const ROUTE_DECISION = Object.freeze({
  VERIFIED: 'verified-route',
  PENDING: 'pending-model',
  IDENTITY_CONFLICT: 'identity-conflict',
  IDENTITY_UNAVAILABLE: 'identity-unavailable',
  EVIDENCE_CONFLICT: 'evidence-conflict',
  SCREENING_ONLY: 'screening-only',
  SECURITY_UNVERIFIED: 'security-class-unverified',
  UNRESOLVED: 'unresolved',
})

const FINANCIAL_SIC = Object.freeze([
  [6000, 6199, 'bank-credit'],
  [6200, 6299, 'broker-dealer-asset-manager'],
  [6300, 6399, 'insurance-carrier'],
  [6400, 6411, 'insurance-agency'],
  [6798, 6798, 'reit'],
])

export function screeningCategory (sic) {
  const value = Number(sic)
  if (!Number.isInteger(value)) return null
  return FINANCIAL_SIC.find(([from, to]) => value >= from && value <= to)?.[2] ?? null
}

function dateOk (value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) }
function sourceTier (record) {
  const types = new Set((record?.sources ?? []).map((source) => source?.type))
  if (types.has('sec-filing')) return 'primary-regulatory'
  if (types.has('issuer-filing')) return 'issuer-primary'
  if (types.has('third-party')) return 'third-party'
  return 'screening'
}

function identityOf (identity = {}) {
  const currentCik = identity.currentCik ?? null
  const snapshotCik = identity.snapshotCik ?? null
  if (currentCik && snapshotCik && currentCik !== snapshotCik) return 'changed'
  if (!currentCik && snapshotCik) return 'current-unavailable'
  if (currentCik && !snapshotCik) return 'current-only'
  if (currentCik && snapshotCik) return 'matched'
  return 'missing'
}
function evidenceSources (record) {
  return (record?.sources ?? []).map((source) => ({ type: source.type, form: source.form ?? null, filedAt: source.filedAt ?? null, periodEnd: source.periodEnd ?? null, accession: source.accession ?? null, url: source.url ?? null }))
}

/**
 * Resolve the candidate issuer/business/model route for one listing.
 * Screening fields (SIC/name/columns) can locate a filing, but never create a
 * verified route. Evidence is period-effective by `availableAt`.
 */
export function resolveIssuerRoute (options = {}) {
  const {
    symbol, identity = null, decisionDate = null, records = null,
    screening = null, requireSecurityMatch = true,
  } = options
  if (!symbol) throw new TypeError('resolveIssuerRoute requires a symbol')
  const asOf = decisionDate || new Date().toISOString().slice(0, 10)
  if (!dateOk(asOf)) throw new TypeError('decisionDate must be YYYY-MM-DD')
  const allRecords = records ?? (issuerRouteEvidence(symbol) ? [issuerRouteEvidence(symbol)] : [])
  const identityStatus = identityOf(identity || {})
  const currentCik = identity?.currentCik ?? null
  const snapshotCik = identity?.snapshotCik ?? null
  const identityResult = { status: identityStatus, currentCik, snapshotCik, currentName: identity?.currentName ?? null, snapshotName: identity?.snapshotName ?? null, currentTicker: identity?.currentTicker ?? null }
  const screeningResult = screening ? { sic: screening.sic ?? null, sicDescription: screening.sicDescription ?? null, category: screeningCategory(screening.sic), usedForDecision: false } : null
  if (identityStatus === 'changed') {
    return { symbol, decision: ROUTE_DECISION.IDENTITY_CONFLICT, resolved: false, pointEstimateAllowed: false, confidence: 'identity-conflict', route: null, financial: null, modelApplicability: null, reasons: ['SEC_ISSUER_CIK_CHANGED'], identity: identityResult, screening: screeningResult, evidence: null, conflicts: [] }
  }
  if (identityStatus === 'current-unavailable' || identityStatus === 'missing') {
    return { symbol, decision: ROUTE_DECISION.IDENTITY_UNAVAILABLE, resolved: false, pointEstimateAllowed: false, confidence: 'identity-unavailable', route: null, financial: null, modelApplicability: null, reasons: [identityStatus === 'current-unavailable' ? 'CURRENT_SEC_TICKER_UNMAPPED' : 'ISSUER_IDENTITY_NOT_SUPPLIED'], identity: identityResult, screening: screeningResult, evidence: null, conflicts: [] }
  }
  const symbolRecords = allRecords.filter((record) => record?.symbol === symbol)
  const dated = symbolRecords.filter((record) => dateOk(record.availableAt) && record.availableAt <= asOf)
  if (!dated.length) {
    const reasons = ['NO_AVAILABLE_PRIMARY_EVIDENCE']
    if (screeningResult?.category) reasons.push('FINANCIAL_SIC_SCREENING_ONLY')
    return { symbol, decision: ROUTE_DECISION.UNRESOLVED, resolved: false, pointEstimateAllowed: false, confidence: 'unresolved', route: null, financial: null, modelApplicability: null, reasons, identity: identityResult, screening: screeningResult, evidence: null, conflicts: [] }
  }
  if (screeningResult) screeningResult.usedForDecision = false
  const latestAt = dated.map((record) => record.availableAt).sort().at(-1)
  const latest = dated.filter((record) => record.availableAt === latestAt)
  const signature = (record) => [record.business?.financial, record.model?.route, record.model?.applicability, record.ticker].join('|')
  const latestSignatures = new Set(latest.map(signature))
  const historicalConflicts = dated.filter((record) => record.availableAt !== latestAt && !latestSignatures.has(signature(record))).map((record) => record.id)
  if (latestSignatures.size > 1) {
    return { symbol, decision: ROUTE_DECISION.EVIDENCE_CONFLICT, resolved: false, pointEstimateAllowed: false, confidence: 'conflict', route: null, financial: null, modelApplicability: null, reasons: ['PRIMARY_EVIDENCE_CONFLICT'], identity: identityResult, screening: screeningResult, evidence: { at: latestAt, recordIds: latest.map((record) => record.id), sources: latest.flatMap(evidenceSources) }, conflicts: latest.map((record) => record.id) }
  }
  const record = latest[0]
  const tier = sourceTier(record)
  if (!record.cik || !record.ticker) {
    return { symbol, decision: ROUTE_DECISION.UNRESOLVED, resolved: false, pointEstimateAllowed: false, confidence: 'unresolved', route: null, financial: null, modelApplicability: null, reasons: ['EVIDENCE_ISSUER_IDENTIFIERS_MISSING'], identity: identityResult, screening: screeningResult, evidence: { recordId: record.id, sources: evidenceSources(record) }, conflicts: historicalConflicts }
  }
  if (record.cik && currentCik && record.cik !== currentCik) {
    return { symbol, decision: ROUTE_DECISION.IDENTITY_CONFLICT, resolved: false, pointEstimateAllowed: false, confidence: 'identity-conflict', route: null, financial: null, modelApplicability: null, reasons: ['EVIDENCE_CIK_DIFFERS_FROM_CURRENT_ISSUER'], identity: identityResult, screening: screeningResult, evidence: { recordId: record.id, sources: evidenceSources(record) }, conflicts: [record.id] }
  }
  if (record.cik && snapshotCik && record.cik !== snapshotCik) {
    return { symbol, decision: ROUTE_DECISION.IDENTITY_CONFLICT, resolved: false, pointEstimateAllowed: false, confidence: 'identity-conflict', route: null, financial: null, modelApplicability: null, reasons: ['EVIDENCE_CIK_DIFFERS_FROM_SNAPSHOT_ISSUER'], identity: identityResult, screening: screeningResult, evidence: { recordId: record.id, sources: evidenceSources(record) }, conflicts: [record.id] }
  }
  if (requireSecurityMatch && identity?.currentTicker && record.ticker && identity.currentTicker !== record.ticker) {
    return { symbol, decision: ROUTE_DECISION.SECURITY_UNVERIFIED, resolved: false, pointEstimateAllowed: false, confidence: 'security-unverified', route: null, financial: null, modelApplicability: null, reasons: ['CURRENT_TICKER_NOT_COVERED_BY_PRIMARY_EVIDENCE'], identity: identityResult, screening: screeningResult, evidence: { recordId: record.id, sources: evidenceSources(record) }, conflicts: historicalConflicts }
  }
  const model = record.model || {}
  const route = model.route ?? null
  const applicability = model.applicability ?? 'unverified'
  const evidence = { at: record.availableAt, recordId: record.id, tier, periodEnd: record.sources?.find((source) => source.periodEnd)?.periodEnd ?? null, sources: evidenceSources(record), reviewStatus: record.reviewStatus ?? 'candidate-primary-source-reviewed' }
  if (tier !== 'primary-regulatory' && tier !== 'issuer-primary') {
    return { symbol, decision: ROUTE_DECISION.SCREENING_ONLY, resolved: false, pointEstimateAllowed: false, confidence: 'screening', route: null, financial: null, modelApplicability: null, reasons: ['NO_DIRECT_PRIMARY_EVIDENCE'], identity: identityResult, screening: screeningResult, evidence, conflicts: historicalConflicts }
  }
  const legal = route === 'residual-income' || route === 'owner-funding-consistent'
  if (typeof record.business?.financial !== 'boolean' || !record.business?.category) {
    return { symbol, decision: ROUTE_DECISION.UNRESOLVED, resolved: false, pointEstimateAllowed: false, confidence: 'unresolved', route: legal ? route : null, financial: null, modelApplicability: applicability, reasons: ['BUSINESS_EVIDENCE_INCOMPLETE'], identity: identityResult, screening: screeningResult, evidence, conflicts: historicalConflicts }
  }
  if (applicability === 'verified' && legal) {
    if (record.business.financial === true && route === 'owner-funding-consistent') {
      return { symbol, decision: ROUTE_DECISION.UNRESOLVED, resolved: false, pointEstimateAllowed: false, confidence: 'unresolved', route, financial: true, modelApplicability: applicability, reasons: ['FINANCIAL_BUSINESS_OWNER_MODEL_CONFLICT'], identity: identityResult, screening: screeningResult, evidence, conflicts: historicalConflicts }
    }
    return { symbol, decision: ROUTE_DECISION.VERIFIED, resolved: true, pointEstimateAllowed: true, confidence: 'verified', route, financial: record.business.financial, modelApplicability: applicability, reasons: [], identity: identityResult, screening: screeningResult, evidence, conflicts: historicalConflicts }
  }
  if (applicability === 'pending' || route === 'industry-model-pending') {
    return { symbol, decision: ROUTE_DECISION.PENDING, resolved: false, pointEstimateAllowed: false, confidence: 'model-pending', route: legal ? route : null, financial: record.business?.financial === true, modelApplicability: applicability, reasons: ['MODEL_APPLICABILITY_NOT_VERIFIED'], identity: identityResult, screening: screeningResult, evidence, conflicts: historicalConflicts }
  }
  return { symbol, decision: ROUTE_DECISION.UNRESOLVED, resolved: false, pointEstimateAllowed: false, confidence: 'unresolved', route: legal ? route : null, financial: record.business?.financial === true, modelApplicability: applicability, reasons: ['UNSUPPORTED_MODEL_DECISION'], identity: identityResult, screening: screeningResult, evidence, conflicts: historicalConflicts }
}

export function resolveAllCandidateRoutes (identities = {}, decisionDate = '2026-12-30', screening = {}) {
  return Object.keys(ISSUER_ROUTE_EVIDENCE).map((symbol) => resolveIssuerRoute({ symbol, identity: identities[symbol] ?? null, decisionDate, screening: screening[symbol] ?? null }))
}
