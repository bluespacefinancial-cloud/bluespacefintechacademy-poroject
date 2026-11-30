import PropTypes from 'prop-types'
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl'

/**
 * Image whose `src` may be a private Supabase Storage reference. The signed
 * URL is resolved by the shared hook, with the same cache used by the player.
 */
export default function StorageImage({ src, alt = '', ...props }) {
  const resolved = useResolvedMediaUrl(src)
  if (!resolved) return null
  return <img src={resolved} alt={alt} {...props} />
}

StorageImage.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string,
}
