/**
 * Client for the BlueSPACE Supabase backend.
 *
 * The React app talks directly to Supabase (PostgREST-compatible API + GoTrue
 * auth). Laravel is kept in `backend/` but is no longer called by the client.
 *
 * This module exposes the same `api` interface the rest of the app already
 * uses (`from`, `select`, `eq`, `insert`, `update`, `upsert`, `delete`,
 * `rpc`, `uploadMedia`, `auth.*`), so page code does not change.
 */

import { createClient } from '@supabase/supabase-js'
import { parseStoredReference } from './mediaReferences'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn(
    'Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in client/.env',
  )
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storageKey: 'bluespace-supabase-auth',
    autoRefreshToken: true,
    persistSession: true,
  },
})

export class ApiError extends Error {
  constructor(message, { status = 0, code = null, details = null, hint = null } = {}) {
    super(message || 'Request failed')
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.hint = hint
  }
}

const authListeners = new Set()

function storeSession(session) {
  if (!session?.access_token || !session?.user) return
  localStorage.setItem('bluespace-token', session.access_token)
  localStorage.setItem('bluespace-user', JSON.stringify(session.user))
}

function clearSession() {
  localStorage.removeItem('bluespace-token')
  localStorage.removeItem('bluespace-user')
}

function emit(event, session) {
  for (const listener of authListeners) {
    try {
      listener(event, session)
    } catch (error) {
      console.error('Auth listener failed:', error)
    }
  }
}

/**
 * Wrap a Supabase PostgrestFilterBuilder so it matches the legacy QueryBuilder
 * interface used by the app: chainable methods, then() for await, and an
 * explicit execute() that returns { data, error, count, status }.
 */
class SupabaseQuery {
  constructor(builder) {
    this.builder = builder
    this._executed = false
  }

  select(columns, options = {}) {
    this.builder = this.builder.select(columns, options)
    return this
  }

  insert(values) {
    this.builder = this.builder.insert(values)
    return this
  }

  update(values) {
    this.builder = this.builder.update(values)
    return this
  }

  upsert(values, options = {}) {
    this.builder = this.builder.upsert(values, options)
    return this
  }

  delete() {
    this.builder = this.builder.delete()
    return this
  }

  eq(column, value) {
    this.builder = this.builder.eq(column, value)
    return this
  }

  in(column, values) {
    this.builder = this.builder.in(column, values)
    return this
  }

  is(column, value) {
    this.builder = this.builder.is(column, value)
    return this
  }

  not(column, operator, value) {
    this.builder = this.builder.not(column, operator, value)
    return this
  }

  gte(column, value) {
    this.builder = this.builder.gte(column, value)
    return this
  }

  lte(column, value) {
    this.builder = this.builder.lte(column, value)
    return this
  }

  ilike(column, pattern) {
    this.builder = this.builder.ilike(column, pattern)
    return this
  }

  or(conditions) {
    this.builder = this.builder.or(conditions)
    return this
  }

  order(column, opts = {}) {
    this.builder = this.builder.order(column, opts)
    return this
  }

  limit(count) {
    this.builder = this.builder.limit(count)
    return this
  }

  range(from, to) {
    this.builder = this.builder.range(from, to)
    return this
  }

  single() {
    this.builder = this.builder.single()
    return this
  }

  maybeSingle() {
    this.builder = this.builder.maybeSingle()
    return this
  }

  async execute() {
    if (this._executed) {
      return this.builder
    }
    this._executed = true
    const { data, error, count, status } = await this.builder
    return {
      data,
      error: error ? new ApiError(error.message, { status, code: error.code }) : null,
      count,
      status,
    }
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject)
  }
}

function from(table) {
  return new SupabaseQuery(supabase.from(table))
}

async function rpc(functionName, parameters = {}) {
  const { data, error, status } = await supabase.rpc(functionName, parameters)
  return {
    data,
    error: error ? new ApiError(error.message, { status }) : null,
    status,
  }
}

// ----- Auth ---------------------------------------------------------------

async function signInWithPassword({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return { data: { user: null, session: null }, error: new ApiError(error.message, { status: error.status ?? 400, code: error.code }) }
  }
  if (data.session) {
    storeSession(data.session)
    emit('SIGNED_IN', data.session)
  }
  return { data: { user: data.user, session: data.session }, error: null }
}

async function signOut() {
  // Always clear the SDK session, even if a legacy mirror key is missing.
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    return { error: error ? new ApiError(error.message, { status: error.status ?? 400, code: error.code }) : null }
  } finally {
    clearSession()
    emit('SIGNED_OUT', null)
  }
}

async function getSession() {
  const { data, error } = await supabase.auth.getSession()
  if (error) {
    clearSession()
    return { data: { session: null }, error: new ApiError(error.message, { status: error.status ?? 400, code: error.code }) }
  }
  if (data.session) {
    storeSession(data.session)
  }
  return { data: { session: data.session ?? null }, error: null }
}

async function getUser() {
  const { data, error } = await supabase.auth.getUser()
  if (error) {
    clearSession()
    return { data: { user: null }, error: new ApiError(error.message, { status: error.status ?? 400, code: error.code }) }
  }
  if (data.user) {
    localStorage.setItem('bluespace-user', JSON.stringify(data.user))
  }
  return { data: { user: data.user ?? null }, error: null }
}

async function updateUser(attributes = {}) {
  const { data, error } = await supabase.auth.updateUser(attributes)
  if (error) {
    return { data: { user: null }, error: new ApiError(error.message, { status: error.status ?? 400, code: error.code }) }
  }
  if (data.user) {
    localStorage.setItem('bluespace-user', JSON.stringify(data.user))
    emit('USER_UPDATED', { user: data.user })
  }
  return { data: { user: data.user, profile: data.user }, error: null }
}

async function resetPasswordForEmail(email, { redirectTo } = {}) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  return error
    ? { data: null, error: new ApiError(error.message, { status: error.status ?? 400, code: error.code }) }
    : { data: null, error: null }
}

async function resend({ email, options } = {}) {
  const { error } = await supabase.auth.resend({ email, type: 'signup', options })
  return error
    ? { data: null, error: new ApiError(error.message, { status: error.status ?? 400, code: error.code }) }
    : { data: null, error: null }
}

function onAuthStateChange(callback) {
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' && session) {
      storeSession(session)
      emit('SIGNED_IN', session)
    } else if (event === 'SIGNED_OUT') {
      clearSession()
      emit('SIGNED_OUT', null)
    } else if (event === 'TOKEN_REFRESHED' && session) {
      storeSession(session)
      emit('TOKEN_REFRESHED', session)
    } else if (event === 'PASSWORD_RECOVERY') {
      emit('PASSWORD_RECOVERY', session ?? null)
    }
    callback(event, session)
  })

  return {
    data: {
      subscription: {
        unsubscribe: () => subscription.unsubscribe(),
      },
    },
  }
}

async function changePassword({ currentPassword, newPassword }) {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user?.email) return { error: new ApiError('Sign in again before changing your password.') }
  // Reauthenticate without replacing the active browser session or publishing auth events.
  const verifier = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const { error: verificationError } = await verifier.auth.signInWithPassword({ email: user.email, password: currentPassword })
  if (verificationError) return { error: new ApiError('Your current password is incorrect.') }
  try {
    return await updateUser({ password: newPassword })
  } finally {
    await verifier.auth.signOut({ scope: 'local' })
  }
}

// ----- Media upload and signed playback -----------------------------------

const SIGNED_URL_TTL_SECONDS = 60 * 60
const signedUrlCache = new Map()

/**
 * Resolve a stored media value to a URL the browser can actually load.
 * External URLs (YouTube, etc.) pass through unchanged. Signed URLs are
 * cached for slightly less than their lifetime to avoid a request per render.
 */
async function resolveMediaUrl(value) {
  const reference = parseStoredReference(value, SUPABASE_URL)
  if (!reference) return value || null

  const cacheKey = `${reference.bucket}/${reference.path}`
  const cached = signedUrlCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.url

  const { data, error } = await supabase.storage
    .from(reference.bucket)
    .createSignedUrl(reference.path, SIGNED_URL_TTL_SECONDS)

  if (error || !data?.signedUrl) return null

  signedUrlCache.set(cacheKey, {
    url: data.signedUrl,
    expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
  })
  return data.signedUrl
}

/**
 * Upload one course asset to a private Supabase Storage bucket.
 *
 * Storage and table policies validate role and ownership; the client stores
 * the returned `storage://` reference on the course or lesson row and resolves
 * it to a signed URL whenever the asset is displayed or played.
 */
async function uploadMedia(file, kind) {
  if (!file) {
    return { data: null, error: new ApiError('Choose a file to upload.') }
  }

  const BUCKET_BY_KIND = {
    video: 'videos',
    audio: 'audio',
    caption: 'captions',
    image: 'thumbnails',
  }
  const targetBucket = BUCKET_BY_KIND[kind] || 'media'
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) return { data: null, error: new ApiError('Sign in before uploading an asset.') }
  const fileName = `${authData.user.id}/${crypto.randomUUID()}-${safeName}`

  try {
    let usedBucket = targetBucket
    let uploadRes = await supabase.storage.from(targetBucket).upload(fileName, file, {
      cacheControl: '3600',
      upsert: false,
    })

    // If specific bucket fails, attempt fallback to unified 'media' bucket
    if (uploadRes.error && targetBucket !== 'media') {
      const fallbackName = fileName
      uploadRes = await supabase.storage.from('media').upload(fallbackName, file, {
        cacheControl: '3600',
        upsert: false,
      })
      if (!uploadRes.error) {
        usedBucket = 'media'
      }
    }

    if (uploadRes.error) {
      return { data: null, error: new ApiError(uploadRes.error.message, { status: uploadRes.error.status ?? 400 }) }
    }

    return {
      data: {
        id: uploadRes.data.path,
        kind,
        bucket: usedBucket,
        path: uploadRes.data.path,
        url: `storage://${usedBucket}/${uploadRes.data.path}`,
        mime: file.type,
        bytes: file.size,
        original_name: file.name,
      },
      error: null,
    }
  } catch (error) {
    return {
      data: null,
      error: new ApiError(error.message || 'The upload could not reach the academy service. Check your connection and try again.'),
    }
  }
}

async function invoke(functionName, { body, headers } = {}) {
  return supabase.functions.invoke(functionName, { body, headers })
}

export const api = {
  from,
  rpc,
  uploadMedia,
  resolveMediaUrl,
  auth: {
    signInWithPassword,
    signOut,
    getSession,
    getUser,
    updateUser,
    changePassword,
    resetPasswordForEmail,
    resend,
    onAuthStateChange,
  },
  functions: {
    invoke,
  },
}

export const API_URL = SUPABASE_URL
export default api
