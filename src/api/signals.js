import { ref } from 'vue'
import { validateSignalArtifact } from '../lib/signalPolicyArtifact'
import { SIGNAL_ARTIFACT_STATE } from '../lib/signalPolicyState'
import { getSignalArtifactRelease } from './policy'

export { validateActiveSignalArtifact, validatePausedSignalArtifact, validateSignalArtifact } from '../lib/signalPolicyArtifact'

// Document titles read this ref so a paused artifact is not announced as an active screen.
export const signalArtifactState = ref(SIGNAL_ARTIFACT_STATE.ACTIVE)
// Set only after the metadata and the artifact from that same release validate.
export const signalArtifactUrl = ref('')

export async function getSignalArtifact () {
  const result = await getSignalArtifactRelease(validateSignalArtifact)
  if (!result?.artifact) throw new Error('signal artifact unavailable')
  signalArtifactState.value = result.artifact.state
  signalArtifactUrl.value = import.meta.env.BASE_URL + 'data/valuation/' + result.release + '/signals.json'
  return result.artifact
}

// Legacy path for an error-state link before metadata has loaded.
export const SIGNAL_DATA_URL = import.meta.env.BASE_URL + 'data/signals.json'
