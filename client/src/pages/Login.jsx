import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/backend'
import { LOGIN_PATHS, loginDestination, passwordError } from '../lib/authPolicy'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/card'
import AuthSplitLayout from '../components/auth/AuthSplitLayout'

export default function Login() {
  const { user, login, logout, setUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const role = Object.keys(LOGIN_PATHS).find((key) => LOGIN_PATHS[key] === location.pathname)
  const query = new URLSearchParams(location.search)
  const [email, setEmail] = useState(location.state?.registeredEmail || '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(query.has('emailVerified') ? 'Your email has been verified. Academy approval is also required before you can sign in.' : query.has('pendingVerification') ? 'Check your inbox to verify your email. Academy approval is also required.' : '')
  const [correctPortal, setCorrectPortal] = useState(null)
  const [forceChange, setForceChange] = useState(Boolean(user?.forcePasswordChange))
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resending, setResending] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (loading) return
    setLoading(true); setError(''); setCorrectPortal(null)
    try {
      const account = await login(email, password, role)
      if (account.forcePasswordChange) setForceChange(true)
      else navigate(loginDestination(account.type, location.state?.from), { replace: true })
    } catch (signInError) {
      if (signInError.code === 'WRONG_PORTAL') setCorrectPortal(signInError.loginPath)
      if (signInError.code === 'email_not_confirmed') setNotice('Verify your email before signing in. You can request another verification email below.')
      setError(['ACCOUNT_INACTIVE', 'WRONG_PORTAL'].includes(signInError.code) || signInError.name === 'ProfileLoadError'
        ? signInError.message
        : signInError.status === 429 ? 'Too many sign-in attempts. Please wait and try again.' : 'Unable to sign in. Check your email and password, then try again.')
    } finally { setLoading(false) }
  }
  const changePassword = async (event) => {
    event.preventDefault()
    const validation = passwordError(newPassword)
    if (validation || newPassword !== confirmPassword) { setError(validation || 'Passwords do not match.'); return }
    setLoading(true); setError('')
    try {
      const { error: updateError } = await api.auth.updateUser({ password: newPassword })
      if (updateError) throw updateError
      const { error: flagError } = await api.rpc('clear_my_force_password_change')
      if (flagError) throw flagError
      setUser({ forcePasswordChange: false, force_password_change: 0 })
      navigate(loginDestination(user?.type, location.state?.from), { replace: true })
    } catch (updateError) { setError(updateError.message || 'Unable to update your password. Please try again.') }
    finally { setLoading(false) }
  }
  const resend = async () => {
    if (!email.trim()) { setError('Enter your email address first.'); return }
    setResending(true); setError('')
    try {
      const { error: resendError } = await api.auth.resend({ email: email.trim().toLowerCase(), options: { emailRedirectTo: `${window.location.origin}${LOGIN_PATHS[role] || '/login'}?emailVerified=1` } })
      if (resendError) throw resendError
      setNotice('If verification is needed for this address, a link has been requested. Check your inbox and spam folder.')
    } catch { setError('Unable to request another verification email. Wait a moment and try again.') }
    finally { setResending(false) }
  }
  return <AuthSplitLayout headline="Your academy workspace" description="One shared academy for learners, instructors and partner companies. Sign in to continue your work.">
    <div className="flex flex-1 items-center justify-center px-5 py-10 lg:px-10">
      <div className="w-full max-w-md space-y-6">
        <Card className="border-border shadow-none">
          <CardHeader><CardTitle className="text-2xl">{forceChange ? 'Set your new password' : role ? `${role} sign in` : 'Sign in'}</CardTitle><CardDescription>{forceChange ? 'A new password is required before you can access the academy.' : 'Use the email and password associated with your academy account.'}</CardDescription></CardHeader>
          <CardContent>
            {error && <div role="alert" className="mb-5 rounded-md border border-border bg-muted p-3 text-sm text-foreground">{error}{correctPortal && <Link className="mt-2 block font-semibold underline" to={correctPortal}>Open the correct sign-in page</Link>}</div>}
            {notice && !forceChange && <p role="status" className="mb-5 rounded-md border border-border p-3 text-sm leading-relaxed text-muted-foreground">{notice}</p>}
            <form onSubmit={forceChange ? changePassword : submit} className="space-y-5">
              {!forceChange && <div className="space-y-2"><label htmlFor="login-email" className="text-sm font-medium text-foreground">Email address</label><Input id="login-email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" disabled={loading} /></div>}
              <div className="space-y-2"><label htmlFor="login-password" className="text-sm font-medium text-foreground">{forceChange ? 'New password' : 'Password'}</label><div className="relative"><Input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete={forceChange ? 'new-password' : 'current-password'} required minLength={forceChange ? 8 : undefined} className="pr-12" disabled={loading} value={forceChange ? newPassword : password} onChange={(event) => forceChange ? setNewPassword(event.target.value) : setPassword(event.target.value)} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>{forceChange && <p className="text-xs text-muted-foreground">At least 8 characters. A longer, unique passphrase is recommended.</p>}</div>
              {forceChange && <div className="space-y-2"><label htmlFor="login-confirm" className="text-sm font-medium text-foreground">Confirm new password</label><Input id="login-confirm" type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={loading} /></div>}
              {!forceChange && <Link to="/forgot-password" state={{ email, from: location.pathname }} className="block text-sm text-foreground underline underline-offset-4">Forgot password?</Link>}
              <Button type="submit" disabled={loading} className="w-full">{loading ? 'Please wait…' : forceChange ? 'Update password' : 'Sign in'}</Button>
            </form>
            {forceChange ? <Button variant="link" className="mt-4 px-0" onClick={logout}>Cancel and sign out</Button> : <div className="mt-6 space-y-4 border-t border-border pt-5"><p className="text-sm text-muted-foreground">New to the academy? <Link to="/register" className="font-semibold text-foreground underline underline-offset-4">Submit an application</Link></p><button type="button" onClick={resend} disabled={resending || loading} className="text-left text-sm text-foreground underline underline-offset-4 disabled:opacity-50">{resending ? 'Requesting verification…' : 'Need another verification email?'}</button></div>}
          </CardContent>
        </Card>
        {!forceChange && <nav aria-label="Sign-in options" className="flex flex-wrap justify-center gap-x-5 gap-y-3 text-xs text-muted-foreground">{Object.entries(LOGIN_PATHS).map(([label, path]) => <Link key={path} to={path} aria-current={role === label ? 'page' : undefined} className="hover:text-foreground focus-visible:underline">{label}</Link>)}</nav>}
        <p className="text-center text-xs text-muted-foreground">BlueSPACE Fintech Academy · {new Date().getFullYear()}</p>
      </div>
    </div>
  </AuthSplitLayout>
}
