// Shared labels for the production signal artifact's two selectable states.
// Active is the normal V4.4 comparable-both-margin screen. Paused is the
// reversible fallback when no v3 rollback policy has passed the qualification
// review: the current screen is empty and the last qualified list is reference
// only. The individual-stock pages keep using the verified valuation artifacts.
export const SIGNAL_ARTIFACT_STATE = Object.freeze({ ACTIVE: 'active', PAUSED: 'paused' })

export const PAUSED_SIGNAL_POLICY_ID = 'screeningPaused-noQualifiedRule'
export const PAUSED_SIGNAL_POLICY_VERSION = 'screening-paused-1'

export function isPausedSignalArtifact (artifact) {
  return Boolean(artifact && artifact.state === SIGNAL_ARTIFACT_STATE.PAUSED)
}

export function isActiveSignalArtifact (artifact) {
  return Boolean(artifact && artifact.state === SIGNAL_ARTIFACT_STATE.ACTIVE)
}
