import test from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyMediaSource,
  isPlayableMediaSource,
  isRetryableMediaError,
  mediaErrorMessage,
} from '../src/lib/mediaSource.js'

test('classifies supported media sources', () => {
  assert.equal(classifyMediaSource('https://www.youtube.com/watch?v=abc'), 'external')
  assert.equal(classifyMediaSource('storage://videos/lesson-1/intro.mp4'), 'storage')
  assert.equal(classifyMediaSource(''), 'empty')
  assert.equal(classifyMediaSource(null), 'empty')
})

test('rejects app-local and unsupported media references', () => {
  assert.equal(classifyMediaSource('/videos/intro-fintech.mp4'), 'local')
  assert.equal(classifyMediaSource('./intro.mp4'), 'local')
  assert.equal(classifyMediaSource('videos/intro-fintech.mp4'), 'invalid')
  assert.equal(classifyMediaSource('javascript:alert(1)'), 'invalid')
  assert.equal(isPlayableMediaSource('/videos/intro-fintech.mp4'), false)
  assert.equal(isPlayableMediaSource('https://example.com/lesson.mp4'), true)
})

test('maps MediaError codes to actionable messages', () => {
  assert.match(mediaErrorMessage(2), /connection/i)
  assert.match(mediaErrorMessage(3), /decoded/i)
  assert.match(mediaErrorMessage(4), /unavailable/i)
  assert.match(mediaErrorMessage(undefined), /could not be played/i)
})

test('only retries transient media errors', () => {
  assert.equal(isRetryableMediaError(1), true)
  assert.equal(isRetryableMediaError(2), true)
  assert.equal(isRetryableMediaError(3), false)
  assert.equal(isRetryableMediaError(4), false)
})
