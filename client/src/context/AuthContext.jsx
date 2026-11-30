import { createContext, useContext, useState, useEffect, useRef } from 'react'
import { api } from '../lib/backend'
import { LOGIN_PATHS } from '../lib/authPolicy'
import { PROFILE_COLUMNS } from '../lib/profile'
import toast from 'react-hot-toast'

const AuthContext = createContext(null)

class ProfileLoadError extends Error {
  constructor(cause) {
    super('We could not load your academy profile right now. Please try again shortly.')
    this.name = 'ProfileLoadError'
    this.cause = cause
  }
}

// Role lives in public.users.type, not in the academy API session. Without
// this lookup, a page refresh restores a user with no `type`, which breaks
// every role-gated route and sidebar until the next login.
async function loadProfile(authUser) {
  if (!authUser?.id) return { ...authUser, hasProfile: false }
  const { data: profile, error } = await api
    .from('users')
    // Explicit columns: public.users.password is deliberately not selectable
    // (see lms/database/08_column_grants.sql).
    .select(PROFILE_COLUMNS)
    .eq('auth_user_id', authUser.id)
    .maybeSingle()
  // A failed query is not the same as "no profile": surface it instead of
  // telling an active student their account is deactivated.
  if (error) {
    console.error('Profile lookup failed:', error)
    throw new ProfileLoadError(error)
  }
  return {
    ...authUser,
    ...(profile || {}),
    hasProfile: Boolean(profile),
    // DB column is force_password_change (snake_case); the UI reads camelCase.
    forcePasswordChange: profile?.force_password_change === 1 || profile?.force_password_change === true,
  }
}

// A missing profile or a deactivated account must not be restored into the app.
// RLS already denies their data; clearing the session avoids rendering an empty
// dashboard and makes the block explicit.
function isBlocked(profile) {
  return !profile?.hasProfile || profile?.is_active === 0 || profile?.is_active === false
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const manualSignIn = useRef(false)
  const authGeneration = useRef(0)
  const [loading, setLoading] = useState(true)
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('bluespace-dark-mode')
    if (saved !== null) {
      return saved === 'true'
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  })

  // Synchronize the theme class, native colour-scheme and storage.
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', isDarkMode)
    root.style.colorScheme = isDarkMode ? 'dark' : 'light'
    try {
      localStorage.setItem('bluespace-dark-mode', String(isDarkMode))
    } catch {
      /* ignore unavailable storage */
    }
  }, [isDarkMode])

  // Keep other tabs in sync, and follow the OS only until the user picks a side.
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')

    const onStorage = (event) => {
      if (event.key !== 'bluespace-dark-mode' || event.newValue === null) return
      setIsDarkMode(event.newValue === 'true')
    }
    const onSystemChange = (event) => {
      try {
        if (localStorage.getItem('bluespace-dark-mode') !== null) return
      } catch {
        /* ignore unavailable storage */
      }
      setIsDarkMode(event.matches)
    }

    window.addEventListener('storage', onStorage)
    media?.addEventListener?.('change', onSystemChange)
    return () => {
      window.removeEventListener('storage', onStorage)
      media?.removeEventListener?.('change', onSystemChange)
    }
  }, [])

  const toggleDarkMode = () => {
    setIsDarkMode((prev) => !prev)
  }

  useEffect(() => {
    let active = true
    const initialGeneration = authGeneration.current
    const initAuth = async () => {
      try {
        const { data } = await api.auth.getSession()
        if (data.session?.user && window.location.pathname !== '/reset-password') {
          const profile = await loadProfile(data.session.user)
          if (!active || initialGeneration !== authGeneration.current) return
          if (isBlocked(profile)) {
            await api.auth.signOut()
            setUser(null)
          } else {
            if (active && initialGeneration === authGeneration.current) setUser(profile)
          }
        }
      } catch {
        // A failed session check must not block the sign-in screen. Role gates
        // still apply once a profile loads.
      }
      if (active) setLoading(false)
    }

    initAuth()

    const { data: authListener } = api.auth.onAuthStateChange(
      (event, session) => {
        // Password recovery sessions belong to the reset form. Keep them alive
        // here even when an applicant is not active in the academy yet.
        if (window.location.pathname === '/reset-password') return
        if (event === 'SIGNED_IN' && session?.user && !manualSignIn.current) {
          const generation = ++authGeneration.current
          // Defer the profile lookup so the auth listener returns immediately.
          // The raw session user has no role, so never set it directly.
          setTimeout(() => {
            if (!active || generation !== authGeneration.current) return
            loadProfile(session.user)
              .then((profile) => {
                if (!active || generation !== authGeneration.current) return
                if (isBlocked(profile)) {
                  api.auth.signOut()
                  setUser(null)
                } else {
                  setUser(profile)
                }
              })
              .catch(() => { if (active && generation === authGeneration.current) setUser(null) })
          }, 0)
        } else if (event === 'SIGNED_OUT') {
          authGeneration.current += 1
          setUser(null)
          localStorage.removeItem('token')
          localStorage.removeItem('user')
        }
      }
    )

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  // Session timeout: warn at 28 minutes, auto-logout after 30 minutes of inactivity
  useEffect(() => {
    if (!user) return

    const INACTIVITY_TIMEOUT = 30 * 60 * 1000 // 30 minutes
    const WARN_TIMEOUT = 28 * 60 * 1000 // 28 minutes (2-minute warning)
    let logoutTimer
    let warnTimer

    const resetTimers = () => {
      if (logoutTimer) clearTimeout(logoutTimer)
      if (warnTimer) clearTimeout(warnTimer)
      logoutTimer = setTimeout(() => {
        api.auth.signOut()
        setUser(null)
      }, INACTIVITY_TIMEOUT)
      warnTimer = setTimeout(() => {
        toast('Your session will expire in 2 minutes due to inactivity. Any activity will extend it.')
      }, WARN_TIMEOUT)
    }

    const activityHandler = () => resetTimers()

    window.addEventListener('mousemove', activityHandler)
    window.addEventListener('keydown', activityHandler)
    window.addEventListener('click', activityHandler)
    window.addEventListener('scroll', activityHandler)

    resetTimers()

    return () => {
      if (logoutTimer) clearTimeout(logoutTimer)
      if (warnTimer) clearTimeout(warnTimer)
      window.removeEventListener('mousemove', activityHandler)
      window.removeEventListener('keydown', activityHandler)
      window.removeEventListener('click', activityHandler)
      window.removeEventListener('scroll', activityHandler)
    }
  }, [user])

  const login = async (email, password, expectedRole) => {
    manualSignIn.current = true
    const generation = ++authGeneration.current
    try {
      const { data, error } = await api.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
      if (error) throw error
      const fullUser = await loadProfile(data.user)
      if (isBlocked(fullUser)) {
        const error = new Error('Your account is awaiting approval or is inactive. Contact the academy team for help.')
        error.code = 'ACCOUNT_INACTIVE'
        throw error
      }
      if (!LOGIN_PATHS[fullUser.type]) throw new Error('Your academy role is not configured. Contact the academy team.')
      if (expectedRole && fullUser.type !== expectedRole) {
        const error = new Error(`Use the ${fullUser.type.toLowerCase()} sign-in page for this account.`)
        error.code = 'WRONG_PORTAL'
        error.loginPath = LOGIN_PATHS[fullUser.type]
        throw error
      }
      if (generation !== authGeneration.current) throw new Error('The sign-in was cancelled. Please try again.')
      setUser(fullUser)
      return fullUser
    } catch (error) {
      await api.auth.signOut()
      setUser(null)
      throw error
    } finally {
      manualSignIn.current = false
    }
  }

  const logout = async () => {
    authGeneration.current += 1
    setUser(null)
    await api.auth.signOut()
  }

  const setUserFromProfile = (updates) => {
    authGeneration.current += 1
    setUser((prev) => {
      const next = { ...prev, ...updates }
      return next
    })
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, setUser: setUserFromProfile, isDarkMode, toggleDarkMode }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
