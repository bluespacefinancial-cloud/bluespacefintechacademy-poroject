import test from 'node:test'
import assert from 'node:assert/strict'
import { curriculumForTrack, learningJourney, latestSubmissions, studentNextAction } from '../src/lib/academyFlow.js'

const modules = [{ id: 2, title: 'Operations', track: 'Finops', week_start: 2 }, { id: 1, title: 'Foundations', track: 'All', week_start: 1 }, { id: 3, title: 'Build', track: 'Finsoft', week_start: 2 }]
const lessons = [{ id: 11, module_id: 1, order_index: 1, title: 'Intro' }, { id: 31, module_id: 3, order_index: 1, title: 'Build a ledger' }]
const context = { enrolled: true, labs: [], submissions: [], journey: [] }
test('track matching includes shared curriculum, sorts weeks and excludes other tracks', () => {
  assert.deepEqual(curriculumForTrack(modules, 'Finsoft').map((row) => row.id), [1, 3])
  assert.deepEqual(curriculumForTrack(modules, 'FINOPS').map((row) => row.id), [1, 2])
})
test('all earlier incomplete modules block later modules, even if an intervening module is complete', () => {
  const journey = learningJourney([{ id: 1 }, { id: 2 }, { id: 3 }], [{ id: 11, module_id: 1 }, { id: 21, module_id: 2 }, { id: 31, module_id: 3 }], [{ lesson_id: 21, is_completed: true }])
  assert.deepEqual(journey.map((row) => row.locked), [false, true, true])
})
test('empty modules do not permanently lock the next published lessons', () => {
  assert.equal(learningJourney([{ id: 8 }, { id: 1 }], lessons, [])[1].locked, false)
})
test('first incomplete lesson in the enrolled track determines resume', () => {
  const journey = learningJourney(curriculumForTrack(modules, 'Finsoft'), lessons, [{ lesson_id: 11, is_completed: true }])
  assert.equal(studentNextAction({ ...context, journey }).to, '/lesson/31')
})
test('latest submission wins regardless of input order', () => {
  const submissions = [{ id: 1, lab_id: 5, status: 'submitted', submitted_at: '2026-10-01' }, { id: 2, lab_id: 5, status: 'remediation', submitted_at: '2026-11-01' }]
  assert.equal(latestSubmissions(submissions).get('lab:5').id, 2)
})
test('revision feedback takes priority over learning, while pending grading is not a new submission', () => {
  const journey = learningJourney(curriculumForTrack(modules, 'Finsoft'), lessons, [])
  assert.equal(studentNextAction({ ...context, journey, labs: [{ id: 5, title: 'Ledger' }], submissions: [{ id: 2, lab_id: 5, status: 'remediation' }] }).label, 'Review feedback')
  const done = learningJourney([{ id: 1 }], [lessons[0]], [{ lesson_id: 11, is_completed: true }])
  assert.equal(studentNextAction({ ...context, journey: done, labs: [{ id: 5 }], submissions: [{ id: 2, lab_id: 5, status: 'submitted' }] }).label, 'View submissions')
})
test('missing enrolment and unpublished curriculum have explicit waiting states', () => {
  assert.equal(studentNextAction({ ...context, enrolled: false }).label, 'Complete profile')
  assert.equal(studentNextAction(context).label, 'View learning path')
})
test('lesson completion alone never claims certification', () => {
  const journey = learningJourney([{ id: 1 }], [lessons[0]], [{ lesson_id: 11, is_completed: true }])
  assert.equal(studentNextAction({ ...context, journey }).label, 'Open capstone')
  assert.equal(studentNextAction({ ...context, journey, certificate: { status: 'pending' } }).label, 'Open capstone')
  assert.equal(studentNextAction({ ...context, journey, certificate: { status: 'certified' } }).label, 'View certificate')
})

test('completed lessons lead to published quizzes before capstone, with submitted attempts awaiting review', () => {
  const journey = learningJourney([{ id: 1 }], [lessons[0]], [{ lesson_id: 11, is_completed: true }])
  const assessments = [{ id: 9, title: 'Foundations quiz', type: 'quiz', pass_mark: 70 }]
  assert.equal(studentNextAction({ ...context, journey, assessments }).to, '/quiz/9')
  assert.equal(studentNextAction({ ...context, journey, assessments, attempts: [{ assessment_id: 9, status: 'submitted' }] }).label, 'View assessment status')
  assert.equal(studentNextAction({ ...context, journey, assessments, attempts: [{ assessment_id: 9, status: 'graded', score: 80 }] }).label, 'Open capstone')
})
