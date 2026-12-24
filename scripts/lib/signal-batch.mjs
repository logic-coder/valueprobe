import { POLICY_V1, POLICY_V1_HASH, policyValue } from '../../src/lib/policy.js'
import { buildArtifacts, DATA_DIR } from './policy-artifact.mjs'
import { buildComparableSignalPolicyFromArtifacts, selectSignalArtifact, signalArtifactSha256, signalArtifactText } from '../signal-policy.mjs'

/** Rebuild the v3 control from the same staged snapshots, rates and date as v4. */
export function buildCurrentV3Artifact ({ root = process.cwd(), dataDir = DATA_DIR, generatedAt, declared } = {}) {
  const built = buildArtifacts({
    root, dataDir, generatedAt, declared, policyVersion: POLICY_V1.version,
    valueAt: (prepared, options) => policyValue(prepared.stock, { ...options, units: prepared.units }),
  })
  if (built.problems.length) throw new Error('current v3 comparator: ' + built.problems.join('\n'))
  if (built.artifact.policyVersion !== POLICY_V1.version || built.artifact.policyHash !== POLICY_V1_HASH) {
    throw new Error('current v3 comparator has an unexpected policy identity')
  }
  return { ...built, text: signalArtifactText(built.artifact) }
}

/** The only production signal builder: both arms are in-memory artifacts from one staged batch. */
export function buildSignalArtifactForBatch ({ root = process.cwd(), v3, v4, previous = null } = {}) {
  const active = buildComparableSignalPolicyFromArtifacts({
    root, v3, v4, v3Sha: signalArtifactSha256(v3), v4Sha: signalArtifactSha256(v4),
  })
  const selected = selectSignalArtifact(active, previous)
  return { active, selected, text: signalArtifactText(selected), sha256: signalArtifactSha256(selected) }
}