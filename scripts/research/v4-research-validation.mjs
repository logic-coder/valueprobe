import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { POLICY_V4_HASH } from '../../src/lib/policy.js'
import { preparePublishedInputs } from './v4-published-replay.mjs'
import { buildV4ResearchValidation, validateV4ResearchArtifact } from './v4-research-validation-lib.mjs'
import { scoreV4FinalHoldout } from './v4-ten-year-safety-margin.mjs'
import {
  CURRENT_POLICY_DIAGNOSTIC_PATH, FROZEN_POLICY_REPLAY_PATH, HISTORICAL_VALIDATION_GENERATED_AT, HISTORICAL_VALIDATION_REPORT_PATH,
  frozenPublishedValues, holdoutValueChanges, readFrozenPolicyReplay,
} from './v4-research-validation-history.mjs'

const args = process.argv.slice(2)
const option = (name, fallback = null) => {
  const inline = args.find((arg) => arg.startsWith(`--${name}=`))
  if (inline) return inline.slice(name.length + 3)
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--') ? args[index + 1] : fallback
}
const root = process.cwd()
const panelPath = option('panel', 'scripts/research/v4-research-panel-2015.json')
const riskBudgetPath = option('risk-budget', 'scripts/research/v4-research-risk-budget.json')
const holdoutPath = option('holdout', 'scripts/research/v4-final-holdout-panel-2016.json')
const out = option('out', HISTORICAL_VALIDATION_REPORT_PATH)
const releaseScorePath = option('release-score', 'public/research/v4-release-sample-outcome-score.json')
const check = args.includes('--check')
const writeDiagnostic = args.includes('--diagnostic')
const checkDiagnostic = args.includes('--diagnostic-check')
const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const panel = readJson(panelPath)
const riskBudget = riskBudgetPath ? readJson(riskBudgetPath) : null
const holdoutPanel = holdoutPath ? readJson(holdoutPath) : null
// The sealed holdout must always replay the exact committed panel before it is scored.
const prepared = holdoutPanel ? preparePublishedInputs() : null
if (prepared) assert.deepEqual(JSON.parse(JSON.stringify(prepared.panel)), holdoutPanel, 'The sealed holdout panel is stale; rebuild it before validating')
// Version binding: the committed historical report was produced under policy
// bfd058cf. It is replayed with the frozen holdout values for that policy below,
// never with the current working-tree policy. Current-policy results go to a
// separate diagnostic so the two evidence sets cannot be mixed.
const frozen = holdoutPanel ? readFrozenPolicyReplay(root) : null

function build (publishedValues, policySha256) {
  return buildV4ResearchValidation(panel, { riskBudget, holdoutPanel, releaseCandidatePolicySha256: policySha256,
    scoreTenYearHoldout: prepared
      ? (target, training, budget) => scoreV4FinalHoldout(target, training, budget,
        { publishedValues, publishedOutcomes: prepared.publishedOutcomes })
      : scoreV4FinalHoldout })
}

function finalize (report) {
  report.input = { panel: panelPath, riskBudget: riskBudgetPath, holdout: holdoutPath }
  const historicalPanelPaths = [2010, 2011, 2012, 2013, 2014].map((year) => `scripts/research/pit-panel-${year}-issuer-cohort.json`).concat('scripts/research/pit-panel-2015-expanded.json')
  report.historicalPanelInventory = {
    role: 'development-and-diagnostics-only',
    finalAcceptanceEligible: false,
    reason: 'Existing panels are reused issuer cohorts or survivor-only snapshots, not a new-company, new-period final holdout; histories shorter than ten years remain immature and missing data remains missing.',
    panels: historicalPanelPaths.map((path) => {
      const bytes = readFileSync(resolve(root, path))
      const historical = JSON.parse(bytes)
      const statuses = {}
      for (const company of historical.companies ?? []) statuses[company.status] = (statuses[company.status] ?? 0) + 1
      return { path, asOf: historical.asOf, companies: historical.companies?.length ?? 0, statuses, sha256: sha256(bytes), membershipSemantics: path.includes('issuer-cohort') ? 'frozen-2015-issuer-cohort-not-historical-index-membership' : '2015-index-snapshot' }
    }),
  }
  // The sealed Russell 1000 release sample is scored outside the registered
  // protocol; carry its outcome in the decision record without changing gates.
  const releaseScoreBytes = readFileSync(resolve(root, releaseScorePath))
  const releaseScore = JSON.parse(releaseScoreBytes)
  report.releaseSample = {
    role: releaseScore.role,
    sealedBeforeOutcomes: true,
    score: releaseScorePath,
    scoreSha256: sha256(releaseScoreBytes),
    panel: 'scripts/research/v4-release-outcome-panel-2015.json',
    panelSha256: releaseScore.panelSha256,
    passed: releaseScore.passed,
    powered: releaseScore.power?.powered ?? null,
    universe: releaseScore.universe,
    checks: releaseScore.checks,
    blockingReasons: (() => {
      const rows = (releaseScore.rows ?? []).filter((row) => row.model === 'symmetricBlend' && row.outputStatus === 'ok' && row.quoteComparable === false)
      const counts = {}
      const blocking = new Set(['CASH_UNAVAILABLE', 'ROUTE_UNVERIFIED', 'MODEL_DISAGREEMENT', 'TINY_PRICED_BASE'])
      for (const row of rows) {
        for (const reason of [...(row.warnings ?? []).filter((warning) => blocking.has(warning)), ...(row.entryEvidence?.reasons ?? [])]) {
          counts[reason] = (counts[reason] ?? 0) + 1
        }
      }
      return { outputs: (releaseScore.rows ?? []).filter((row) => row.model === 'symmetricBlend' && row.outputStatus === 'ok').length, blocked: rows.length, reasons: counts }
    })(),
  }
  return report
}

if (writeDiagnostic || checkDiagnostic) {
  const currentReport = finalize(build(prepared ? prepared.publishedValues : null, POLICY_V4_HASH))
  const currentContract = validateV4ResearchArtifact(currentReport)
  if (!currentContract.valid) throw Error(`Invalid v4 current-policy research artifact: ${currentContract.issues.join(',')}`)
  const historicalBytes = readFileSync(resolve(root, HISTORICAL_VALIDATION_REPORT_PATH))
  const historicalReport = JSON.parse(historicalBytes.toString('utf8'))
  const changes = holdoutValueChanges(historicalReport, currentReport)
  const diagnostic = {
    schemaVersion: 1,
    role: 'v4-research-validation-current-policy-diagnostic',
    generatedAt: HISTORICAL_VALIDATION_GENERATED_AT,
    evidenceUse: 'diagnostic-only',
    confirmatory: false,
    notValidation: true,
    publicClaimEffect: 'none',
    currentPolicySha256: POLICY_V4_HASH,
    historicalReport: { path: HISTORICAL_VALIDATION_REPORT_PATH, sha256: sha256(historicalBytes), policySha256: historicalReport.releaseCandidatePolicySha256 },
    frozenPolicyReplay: { path: FROZEN_POLICY_REPLAY_PATH, sha256: frozen?.sha256 ?? null, policySha256: frozen?.frozen.policySha256 ?? null },
    currentReport: { status: currentReport.status, promoted: currentReport.promoted, blockers: currentReport.promotion.blockers },
    changedHoldoutValues: changes,
    changedHoldoutValueCount: changes.length,
    note: 'Diagnostic only. It rescored the sealed holdout with the current working-tree policy to show what would change if the historical report were recomputed today. The committed historical report remains bound to its frozen policy and is replayed with the frozen values; this file is not a validation result, is not release evidence, and must not replace or be merged into the historical report.',
  }
  const body = JSON.stringify(diagnostic, null, 2) + '\n'
  if (checkDiagnostic) {
    const committed = readFileSync(resolve(root, CURRENT_POLICY_DIAGNOSTIC_PATH), 'utf8')
    if (committed !== body) throw Error('V4 current-policy diagnostic differs from the committed diagnostic')
  } else {
    writeFileSync(resolve(root, CURRENT_POLICY_DIAGNOSTIC_PATH), body)
  }
  console.log(JSON.stringify({
    mode: 'current-policy-diagnostic',
    currentPolicySha256: POLICY_V4_HASH,
    historicalPolicySha256: frozen?.frozen.policySha256 ?? null,
    changedHoldoutValues: changes.length,
    out: CURRENT_POLICY_DIAGNOSTIC_PATH,
  }, null, 2))
} else {
  // The committed historical report is reproduced with the frozen policy values
  // and the frozen policy hash. A missing frozen replay would silently mix the
  // batches, so it is required whenever a sealed holdout is scored.
  if (holdoutPanel && !frozen) throw Error('Frozen bfd058cf holdout replay is required for the committed historical report')
  const report = finalize(build(frozen ? frozenPublishedValues(frozen.frozen) : null, frozen ? frozen.frozen.policySha256 : POLICY_V4_HASH))
  const artifactContract = validateV4ResearchArtifact(report)
  if (!artifactContract.valid) throw Error(`Invalid v4 research artifact: ${artifactContract.issues.join(',')}`)
  const body = JSON.stringify(report, null, 2) + '\n'
  if (check) {
    const committed = readFileSync(resolve(root, out), 'utf8')
    if (committed !== body) throw Error('V4 research validation differs from committed research artifact')
  } else {
    writeFileSync(resolve(root, out), body)
  }
  console.log(JSON.stringify({
    status: report.status,
    promoted: report.promoted,
    dataContract: report.dataContract.valid,
    blockers: report.promotion.blockers,
    policySha256: report.releaseCandidatePolicySha256,
    out,
  }, null, 2))
}
