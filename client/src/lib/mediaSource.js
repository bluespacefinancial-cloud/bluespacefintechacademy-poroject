const STORAGE_PREFIX = 'storage://'

/**
 * Classify a lesson media value before handing it to a `<video>`/`<audio>`.
 *
 * Only external provider URLs and private storage references are playable.
 * App-local paths are rejected because they are not part of the private media
 * architecture and, when missing, are served the SPA shell instead of bytes.
 */
export function classifyMediaSource(value) {
  if (typeof value !== 'string') return 'empty'
  const raw = value.trim()
  if (!raw) return 'empty'
  if (raw.startsWith(STORAGE_PREFIX)) return 'storage'
  if (raw.startsWith('/') || raw.startsWith('./') || raw.startsWith('../')) return 'local'

  try {
    const url = new URL(raw)
    return url.protocol === 'http:' || url.protocol === 'https:' ? 'external' : 'invalid'
  } catch {
    return 'invalid'
  }
}

export function isPlayableMediaSource(value) {
  const kind = classifyMediaSource(value)
  return kind === 'storage' || kind === 'external'
}

/**
 * Map the browser's MediaError codes to an accurate, actionable message.
 * Code 4 is almost always a missing/unsupported file, not a network problem.
 */
export function mediaErrorMessage(code) {
  switch (code) {
    case 1:
      return 'Playback was interrupted before the recording started.'
    case 2:
      return 'The recording could not be downloaded. Check your connection and try again.'
    case 3:
      return 'The recording could not be decoded. The file may be incomplete or in an unsupported format.'
    case 4:
      return 'This recording is unavailable. The file may be missing or in an unsupported format.'
    default:
      return 'The recording could not be played.'
  }
}

export function isRetryableMediaError(code) {
  return code === 1 || code === 2
}
