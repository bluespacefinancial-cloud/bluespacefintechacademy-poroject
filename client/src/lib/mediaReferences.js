export const MEDIA_BUCKETS = new Set(['media', 'videos', 'audio', 'thumbnails', 'captions'])

const STORAGE_PREFIX = 'storage://'
const PUBLIC_OBJECT_MARKER = '/storage/v1/object/public/'

function decodePath(path) {
  try {
    return path.split('/').map(decodeURIComponent).join('/')
  } catch {
    return path
  }
}

/**
 * Parse either a `storage://bucket/path` reference or a legacy public object
 * URL into the bucket/path pair needed for a signed URL. External URLs return
 * null so they can pass through unchanged.
 */
export function parseStoredReference(value, supabaseUrl) {
  if (typeof value !== 'string' || !value.trim()) return null
  const raw = value.trim()

  if (raw.startsWith(STORAGE_PREFIX)) {
    const remainder = raw.slice(STORAGE_PREFIX.length)
    const separator = remainder.indexOf('/')
    if (separator < 1) return null
    const bucket = remainder.slice(0, separator)
    const path = decodePath(remainder.slice(separator + 1))
    return MEDIA_BUCKETS.has(bucket) && path ? { bucket, path } : null
  }

  if (!supabaseUrl) return null
  try {
    const parsed = new URL(raw)
    const base = new URL(supabaseUrl)
    if (parsed.origin !== base.origin || !parsed.pathname.startsWith(PUBLIC_OBJECT_MARKER)) return null
    const segments = parsed.pathname.slice(PUBLIC_OBJECT_MARKER.length).split('/')
    const bucket = decodeURIComponent(segments.shift() || '')
    if (!MEDIA_BUCKETS.has(bucket) || segments.length === 0) return null
    return { bucket, path: decodePath(segments.join('/')) }
  } catch {
    return null
  }
}
