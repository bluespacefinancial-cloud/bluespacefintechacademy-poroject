import { useEffect, useState } from 'react'
import { api } from '../lib/backend'

/**
 * Resolve a stored media value to a browser-loadable URL.
 *
 * External URLs are usable immediately. Private storage references are hidden
 * until a signed URL has been issued, so media elements never receive an
 * invalid `storage://` source.
 */
export function useResolvedMediaUrl(value) {
  const [resolved, setResolved] = useState(() => ({
    value,
    url: typeof value === 'string' && !value.startsWith('storage://') ? value : null,
  }))

  useEffect(() => {
    if (!value) return undefined
    let active = true

    api
      .resolveMediaUrl(value)
      .then((url) => {
        if (active) setResolved({ value, url: url || null })
      })
      .catch(() => {
        if (active) setResolved({ value, url: null })
      })

    return () => {
      active = false
    }
  }, [value])

  // Never return a URL resolved for a previous value while the new one loads.
  return resolved.value === value ? resolved.url : null
}

export default useResolvedMediaUrl
