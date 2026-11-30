import test from 'node:test'
import assert from 'node:assert/strict'
import { parseStoredReference } from '../src/lib/mediaReferences.js'

const SUPABASE_URL = 'https://project.supabase.co'

test('storage references resolve to bucket and path', () => {
  assert.deepEqual(parseStoredReference('storage://videos/user-1/recording.mp4', SUPABASE_URL), {
    bucket: 'videos',
    path: 'user-1/recording.mp4',
  })
})

test('nested and encoded paths are preserved', () => {
  assert.deepEqual(
    parseStoredReference('storage://media/user%201/lesson%20one.mp4', SUPABASE_URL),
    { bucket: 'media', path: 'user 1/lesson one.mp4' },
  )
})

test('legacy public object URLs are converted to signed-reference form', () => {
  const url = `${SUPABASE_URL}/storage/v1/object/public/thumbnails/user-2/cover.jpg`
  assert.deepEqual(parseStoredReference(url, SUPABASE_URL), {
    bucket: 'thumbnails',
    path: 'user-2/cover.jpg',
  })
})

test('external URLs and videos remain untouched', () => {
  assert.equal(parseStoredReference('https://youtube.com/watch?v=abc', SUPABASE_URL), null)
  assert.equal(parseStoredReference('', SUPABASE_URL), null)
  assert.equal(parseStoredReference(null, SUPABASE_URL), null)
})

test('unknown buckets and foreign Supabase projects are rejected', () => {
  assert.equal(parseStoredReference('storage://private/secret.mp4', SUPABASE_URL), null)
  assert.equal(parseStoredReference('https://other.supabase.co/storage/v1/object/public/media/a.mp4', SUPABASE_URL), null)
})
