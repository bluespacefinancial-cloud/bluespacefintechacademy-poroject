import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { LOGIN_PATHS, LOGIN_PATH, loginDestination, passwordError } from '../src/lib/authPolicy.js'
import { notificationRoute } from '../src/lib/notifications.js'

test('all academy roles share one sign-in destination', () => {
  assert.equal(LOGIN_PATH, '/login')
  for (const path of Object.values(LOGIN_PATHS)) assert.equal(path, '/login')
})
test('sign-in returns to a local protected destination, rejecting external and auth redirects', () => {
  assert.equal(loginDestination('Student', { pathname: '/lesson/5', search: '?resume=1' }), '/lesson/5?resume=1')
  for (const value of ['https://outside.test', '//outside.test', '/\\outside.test', '/login', '/reset-password', '/partner-login?from=x', '/student-login']) assert.equal(loginDestination('Student', value), '/dashboard')
})
test('password policy supports passphrases and prevents bcrypt truncation', () => {
  assert.equal(passwordError('A longer unique passphrase'), '')
  assert.notEqual(passwordError('short'), '')
  assert.notEqual(passwordError('x'.repeat(73)), '')
  assert.notEqual(passwordError('é'.repeat(37)), '')
})
test('staff certificate notifications lead to panel review and partners avoid student-only links', () => {
  assert.equal(notificationRoute('certificate.issued', 'Administrator'), '/panel-review')
  assert.equal(notificationRoute('certificate.issued', 'Instructor'), '/panel-review')
  assert.equal(notificationRoute('clinic.booked', 'Partner'), '/notifications')
})
test('service worker never caches account-specific requests', () => {
  const handlers = {}
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), {
    self: { addEventListener: (name, handler) => { handlers[name] = handler }, location: { origin: 'https://academy.example' } }, URL,
  })
  for (const [path, method, authenticated] of [['/api/data/users','GET',false],['/data/users','GET',false],['/auth/session','GET',false],['/rpc/private','POST',false],['/some/private/resource','GET',true]]) {
    let intercepted = false
    handlers.fetch({ request: { url: `https://academy.example${path}`, method, headers: { has: () => authenticated } }, respondWith: () => { intercepted = true } })
    assert.equal(intercepted, false, path)
  }
})
