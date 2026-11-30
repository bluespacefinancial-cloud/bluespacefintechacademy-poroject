export const LOGIN_PATHS = {
  Student: '/student-login',
  Instructor: '/instructor-login',
  Partner: '/partner-login',
  Administrator: '/admin-login',
}

export function passwordError(password) {
  if (password.length < 8) return 'Use a password with at least 8 characters.'
  if (new TextEncoder().encode(password).length > 72) return 'Use a password no longer than 72 bytes.'
  return ''
}

export function loginDestination(_role, requested) {
  const path = typeof requested === 'string' ? requested : requested?.pathname
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\r\n]/.test(path)
    || ['/login', '/register', '/reset-password', ...Object.values(LOGIN_PATHS)].some((authPath) => path.split('?')[0] === authPath)) return '/dashboard'
  // Protected routes perform the final role check after a safe local redirect.
  return path + (typeof requested === 'object' ? requested.search || '' : '')
}
