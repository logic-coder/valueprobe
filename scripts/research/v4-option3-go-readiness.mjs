#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const REQUIRED = ['minimumResolvedSignals','maximumUnresolvedShare','economicMargin','minimumPaired','oneSidedConfidence','maximumMissedOpportunityRegression','comparisonCoverageSizing','maximumRefusalRate','maximumSubgroupOverturnRegression','minimumSectorSignals']
const files = { candidateSpec: 'scripts/research/v4-coverage-anchored-candidate.json', temporal2014: 'scripts/research/v4-evidence/midcap-400-2014-anchored-gate-audit-partial.json', issuerIndependent2015: 'scripts/research/v4-evidence/select-sector-2015-anchored-gate-audit.json', supplement2015: 'scripts/research/v4-evidence/select-sector-2015-anchored-companyfacts-supplement-preview.json' }
const spec = read(files.candidateSpec); const a = read(files.temporal2014); const b = read(files.issuerIndependent2015)
const blockers = []
if (spec.id !== 'anchoredCoverageV4' || spec.policyVersion !== 'v4-coverage-anchor-1') blockers.push('anchored candidate spec identity mismatch')
for (const [name, report] of [['2014-temporal', a], ['2015-issuer-independent', b]]) {
  for (const gate of REQUIRED) { if (!report.checks?.[gate]) blockers.push(`${name}: missing gate ${gate}`); else if (report.checks[gate].passes !== true) blockers.push(`${name}: failed gate ${gate}`) }
  if (report.paired?.lower95 === null || report.paired?.lower95 === undefined) blockers.push(`${name}: paired lower95 missing`)
}
if (b.independence?.issuerOverlapWith2014EntrySample !== 0 || b.independence?.issuerOverlapWith2013EntrySample !== 0) blockers.push('2015 issuer-independence overlap is not zero')
let review = null; try { review = read('scripts/research/v4-option3-independent-review.json') } catch { review = null }
if (!review) blockers.push('independentApproval=false (independent review missing)')
else {
  if (review.independentApproval !== true) blockers.push('independentApproval=false')
  const missingEvidence = ['reviewer','independence','at','result'].filter((k) => !review[k]); if (!Array.isArray(review.commands) || review.commands.length === 0) missingEvidence.push('commands')
  if (missingEvidence.length) blockers.push(`independent review evidence incomplete: ${missingEvidence.join(', ')}`)
  if (!review.artifactHashes || typeof review.artifactHashes !== 'object') blockers.push('independent review artifactHashes missing')
}
const hashes = { candidateSpec: sha(files.candidateSpec), temporal2014: sha(files.temporal2014), issuerIndependent2015: sha(files.issuerIndependent2015), supplement2015: sha(files.supplement2015) }
if (review?.artifactHashes) for (const [k,v] of Object.entries(hashes)) if (review.artifactHashes[k] !== v) blockers.push(`independent review artifact hash mismatch: ${k}`)
const result = { schemaVersion: 1, role: 'option3-full-go-readiness', candidate: { id: spec.id, policyVersion: spec.policyVersion }, status: blockers.length ? 'blocked' : 'eligible-for-independent-review', ready: blockers.length === 0, blockers, hashes }
console.log(JSON.stringify(result, null, 2))
process.exit(result.ready ? 0 : 1)
