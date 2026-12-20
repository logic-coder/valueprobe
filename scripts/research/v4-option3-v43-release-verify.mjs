import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, normalize, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const V43_MANIFEST = 'scripts/research/v4-option3-v43-release-manifest.json'
export const V43_MANIFEST_SHA256 = 'fbeb6984a15fe80d639dae3fa4983d0f70a31f0fdfbebf6a31de59d1b78861b5'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const insideRoot = (root, rel) => {
  if (typeof rel !== 'string' || rel.length === 0 || isAbsolute(rel)) return null
  const abs = resolve(root, normalize(rel))
  const back = relative(resolve(root), abs)
  if (!back || back.startsWith('..') || isAbsolute(back)) return null
  return abs
}

export function verifyV43Release (root = process.cwd(), options = {}) {
  const expectedManifest = options.expectedManifestSha256 ?? V43_MANIFEST_SHA256
  const manifestPath = options.manifestPath ?? V43_MANIFEST
  const report = { schemaVersion: 1, ok: false, root: resolve(root), manifest: manifestPath, checks: {}, problems: [] }
  const fail = (name, detail) => { report.checks[name] = false; report.problems.push({ check: name, detail }) }
  const pass = (name) => { report.checks[name] = true }
  const absManifest = insideRoot(root, manifestPath)
  if (!absManifest || !existsSync(absManifest)) { fail('manifestExists', 'manifest path is missing or outside root'); return report }
  const manifestBytes = readFileSync(absManifest)
  const manifestDigest = sha256(manifestBytes)
  report.manifestSha256 = manifestDigest
  if (manifestDigest === expectedManifest) pass('manifestDigest'); else fail('manifestDigest', `expected ${expectedManifest}, got ${manifestDigest}`)
  let manifest
  try { manifest = JSON.parse(manifestBytes.toString('utf8')) } catch (error) { fail('manifestJson', String(error)); return report }
  pass('manifestJson')
  report.productionCutoverExecuted = manifest.productionCutoverExecuted === true
  report.status = manifest.status ?? null
  if (manifest.schemaVersion === 1) pass('manifestSchema'); else fail('manifestSchema', `unexpected ${manifest.schemaVersion}`)
  if (manifest.role === 'anchoredCoverageV4.3-release-manifest') pass('manifestRole'); else fail('manifestRole', String(manifest.role))
  const artifacts = manifest.artifacts && typeof manifest.artifacts === 'object' ? manifest.artifacts : {}
  const names = Object.keys(artifacts)
  if (names.length === 12) pass('artifactCount'); else fail('artifactCount', `expected 12, got ${names.length}`)
  let matching = 0
  for (const rel of names) {
    const abs = insideRoot(root, rel)
    if (!abs) { report.problems.push({ check: 'artifactPath', detail: `unsafe path ${rel}` }); continue }
    if (!existsSync(abs)) { report.problems.push({ check: 'artifactExists', detail: `missing ${rel}` }); continue }
    if (!statSync(abs).isFile()) { report.problems.push({ check: 'artifactFile', detail: `not a file ${rel}` }); continue }
    const actual = sha256(readFileSync(abs))
    if (actual === artifacts[rel]) matching += 1
    else report.problems.push({ check: 'artifactHash', detail: `${rel}: expected ${artifacts[rel]}, got ${actual}` })
  }
  report.artifactHashesMatched = matching
  if (matching === 12) pass('artifactHashes'); else fail('artifactHashes', `${matching}/12 matched`)
  if (report.problems.some((p) => p.check !== 'artifactHash')) { report.checks.artifactFiles = false } else { pass('artifactFiles') }

  const readArtifact = (suffix) => {
    const rel = names.find((name) => name.endsWith(suffix))
    if (!rel) return null
    try { return JSON.parse(readFileSync(resolve(root, rel), 'utf8')) } catch { return null }
  }
  const candidate = readArtifact('v4-option3-v43-bothmargin10-candidate.json')
  const full = readArtifact('v4-option3-v43-full-deployment-decision.json')
  const gate = readArtifact('v4-option3-spy-2013q1-decision.json')
  const score = readArtifact('v4-option3-spy-2013q1-score.json')
  const review = readArtifact('v4-option3-v43-independent-review-2013q1.json')
  const shadow = readArtifact('v4-option3-v43-shadow-validation-report.json')
  const semantic = {
    manifestClaimsPassed: manifest.checksPassed === true,
    manifestDecisionGo: manifest.decision === 'go',
    manifestCandidateMatches: manifest.candidateId === 'anchoredCoverageV4.3-bothMargin10' && candidate?.id === manifest.candidateId && candidate?.policyVersion === 'v4.3-both-margin-10',
    manifestArtifactSetDeclaresGatePass: manifest.checks?.gatePass === true && manifest.checks?.allSafetyGatesPass === true && manifest.checks?.gateDecision === 'shadow' && manifest.checks?.independentApproval === true,
    gateDecisionShadow: gate?.decision === 'shadow' && gate?.shadow === true && gate?.decisionBasis?.primaryPass === true && gate?.decisionBasis?.safetyPass === true,
    gateNoFailedGates: Array.isArray(gate?.failedGates) && gate.failedGates.length === 0 && Array.isArray(gate?.failedGatesAfterStage3Addendum) && gate.failedGatesAfterStage3Addendum.length === 0,
    gateAllNineSafetyGatesPass: gate?.safetyGates && Object.keys(gate.safetyGates).length === 9 && Object.values(gate.safetyGates).every((g) => g.passes === true),
    gateAndScoreAgree: gate?.primaryEstimand?.estimate === score?.primaryEstimand?.estimate && gate?.primaryEstimand?.lower95 === score?.primaryEstimand?.lower95 && gate?.primaryEstimand?.clusters === score?.primaryEstimand?.clusters,
    gateBoundaryPositive: gate?.primaryEstimand?.estimate > 0 && gate?.primaryEstimand?.lower95 > 0,
    fullDeploymentGo: full?.decision === 'go' && full?.status === 'full-replacement-approved' && full?.rollout?.productionChangedByThisRecord === false,
    independentReviewApproved: review?.independentApproval === true && Array.isArray(review?.findings) && review.findings.some((f) => f.status === 'pass'),
    shadowOutputValidated: shadow?.status === 'shadow-output-validation-pass' && shadow?.checks?.candidateSignalsSubsetOfV3Positive === true && shadow?.checks?.allCandidateRowsShowBothMarginsGE10 === true,
    shadowCountsAre138of220: shadow?.candidateSignals === 138 && shadow?.v3PositiveSignals === 220 && shadow?.candidatePointEstimateAllowed === 88,
    gateCandidateSpecHash: gate?.candidate?.specSha256 === artifacts['scripts/research/v4-option3-v43-bothmargin10-candidate.json'],
    fullReviewHash: full?.basis?.independentReview?.sha256 === artifacts['scripts/research/v4-option3-v43-independent-review-2013q1.json'],
    fullGateHash: full?.basis?.preRegisteredGatePass?.sha256 === artifacts['scripts/research/v4-option3-spy-2013q1-decision.json'],
    fullShadowHash: full?.basis?.shadowValidation?.sha256 === artifacts['scripts/research/v4-option3-v43-shadow-validation-report.json']
  }
  report.semanticChecks = semantic
  for (const [name, value] of Object.entries(semantic)) { if (value === true) pass(name); else fail(name, 'semantic check failed') }
  report.ok = Object.values(report.checks).every(Boolean) && report.problems.length === 0
  return report
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const report = verifyV43Release(process.cwd())
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
  if (!report.ok) process.exitCode = 1
}
