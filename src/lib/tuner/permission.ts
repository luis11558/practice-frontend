/** Microphone availability and error classification. Pure: the environment comes in as arguments. */

export type MicProblem = 'insecure' | 'unsupported' | 'denied' | 'no-device' | 'busy' | 'error'

export type MicEnvironment = {
  isSecureContext: boolean
  hasGetUserMedia: boolean
  hasAudioContext: boolean
}

/** A reason the tuner cannot even try, or `null` when it can ask for the microphone. */
export function micBlocker(env: MicEnvironment): 'insecure' | 'unsupported' | null {
  if (!env.isSecureContext) return 'insecure'
  if (!env.hasGetUserMedia || !env.hasAudioContext) return 'unsupported'
  return null
}

/** Maps what `getUserMedia` (or the AudioContext) threw to a state the UI explains. */
export function classifyMicError(error: unknown): MicProblem {
  const name =
    typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : ''
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'no-device'
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'busy'
    default:
      return name === 'TypeError' ? 'unsupported' : 'error'
  }
}

/** Initial state from the Permissions API answer (when the browser has it) and the device list. */
export function initialMicState(
  permission: PermissionState | null,
  audioInputs: number | null,
): 'denied' | 'no-device' | 'prompt' {
  if (permission === 'denied') return 'denied'
  if (audioInputs === 0) return 'no-device'
  return 'prompt'
}
