/**
 * Every academy role signs in through one route. Role checks still happen in
 * ProtectedRoute and in the database; the URL does not need to encode a role.
 */
export const LOGIN_PATH = '/login'

/** Old role-specific bookmarks and email links remain valid aliases. */
export const LEGACY_LOGIN_PATHS = ['/student-login', '/instructor-login', '/partner-login', '/admin-login']

/**
 * Kept as a map so callers can confirm that a profile role is supported.
 * All roles resolve to the shared sign-in route.
 */
export const LOGIN_PATHS = {
  Student: LOGIN_PATH,
  Instructor: LOGIN_PATH,
  Partner: LOGIN_PATH,
  Administrator: LOGIN_PATH,
}

export function passwordError(password) {
  if (password.length < 8) return 'Use a password with at least 8 characters.'
  if (new TextEncoder().encode(password).length > 72) return 'Use a password no longer than 72 bytes.'
  return ''
}

export function loginDestination(_role, requested) {
  const path = typeof requested === 'string' ? requested : requested?.pathname
  const authPaths = [LOGIN_PATH, '/register', '/reset-password', ...LEGACY_LOGIN_PATHS]
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\r\n]/.test(path)
    || authPaths.some((authPath) => path.split('?')[0] === authPath)) return '/dashboard'
  // Protected routes perform the final role check after a safe local redirect.
  return path + (typeof requested === 'object' ? requested.search || '' : '')
}
