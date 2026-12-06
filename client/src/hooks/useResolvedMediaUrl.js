import { useEffect, useState } from 'react'
import { api } from '../lib/backend'

function initialResolution(value) {
  const hasValue = typeof value === 'string' && value.trim() !== ''
  return {
    value,
    url: hasValue && !value.startsWith('storage://') ? value : null,
    status: hasValue ? (value.startsWith('storage://') ? 'loading' : 'ready') : 'empty',
  }
}

/**
 * Resolve a stored media value and expose its loading/error state.
 *
 * MediaPlayer uses the status to distinguish "signing a private URL" from
 * "the reference cannot be resolved", so a failed signed URL does not spin
 * forever. Callers that only need the URL keep using useResolvedMediaUrl.
 */
export function useResolvedMediaUrlState(value) {
  const [resolved, setResolved] = useState(() => initialResolution(value))

  useEffect(() => {
    if (!value) return undefined
    let active = true

    api
      .resolveMediaUrl(value)
      .then((url) => {
        if (active) setResolved({ value, url: url || null, status: url ? 'ready' : 'error' })
      })
      .catch(() => {
        if (active) setResolved({ value, url: null, status: 'error' })
      })

    return () => {
      active = false
    }
  }, [value])

  // Never return a URL/status resolved for a previous value while a new one loads.
  return resolved.value === value ? resolved : initialResolution(value)
}

export function useResolvedMediaUrl(value) {
  return useResolvedMediaUrlState(value).url
}

export default useResolvedMediaUrl
