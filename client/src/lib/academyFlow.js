/** Shared curriculum ordering and next-action rules for the student workspace. */
export function curriculumForTrack(modules, track) {
  return modules
    .filter((module) => !module.track || module.track.toLowerCase() === 'all' || module.track.toLowerCase() === track?.toLowerCase())
    .sort((a, b) => (a.week_start ?? 0) - (b.week_start ?? 0) || a.id - b.id)
}

export function learningJourney(modules, lessons, progress) {
  const complete = new Set(progress.filter((row) => Boolean(row.is_completed)).map((row) => row.lesson_id))
  let blocked = false
  return modules.map((module) => {
    const content = lessons.filter((lesson) => lesson.module_id === module.id).sort((a, b) => a.order_index - b.order_index || a.id - b.id)
    const completed = content.filter((lesson) => complete.has(lesson.id)).length
    const done = content.length > 0 && completed === content.length
    const locked = blocked
    // Empty published modules must not block the rest of the curriculum.
    if (content.length && !done) blocked = true
    return { ...module, lessons: content, completed, done, locked, nextLesson: content.find((lesson) => !complete.has(lesson.id)), percent: content.length ? Math.round(completed / content.length * 100) : 0 }
  })
}

export function latestSubmissions(submissions) {
  const latest = new Map()
  for (const row of [...submissions].sort((a, b) => new Date(b.submitted_at || b.created_at || 0) - new Date(a.submitted_at || a.created_at || 0) || b.id - a.id)) {
    const key = row.lab_id ? `lab:${row.lab_id}` : `assessment:${row.assessment_id}`
    if (!latest.has(key)) latest.set(key, row)
  }
  return latest
}

export function studentNextAction({ enrolled, journey, labs, submissions, certificate, capstone, assessments = [], attempts = [] }) {
  if (!enrolled) return { title: 'Your cohort assignment is next', detail: 'An academy administrator will assign your cohort and track. You can complete your profile while you wait.', to: '/profile-settings', label: 'Complete profile' }
  const latest = latestSubmissions(submissions)
  const revision = labs.find((lab) => latest.get(`lab:${lab.id}`)?.status === 'remediation')
  if (revision) return { title: `Revise: ${revision.title}`, detail: 'Your instructor has requested changes. Read the feedback before resubmitting.', to: `/lab-workspace?lab=${revision.id}`, label: 'Review feedback' }
  const next = journey.find((module) => !module.locked && module.nextLesson)
  if (next) return { title: next.nextLesson.title, detail: `${next.title} · ${next.completed} of ${next.lessons.length} lessons complete`, to: `/lesson/${next.nextLesson.id}`, label: next.completed ? 'Continue learning' : 'Start learning' }
  const outstanding = labs.find((lab) => !latest.has(`lab:${lab.id}`))
  if (outstanding) return { title: `Submit: ${outstanding.title}`, detail: 'Your lesson reading is complete. Finish your practical work before moving to certification.', to: `/lab-workspace?lab=${outstanding.id}`, label: 'Open lab' }
  if (!journey.some((module) => module.lessons.length)) return { title: 'Your curriculum is being prepared', detail: 'Your teaching team will publish learning content for your cohort and track.', to: '/my-learning', label: 'View learning path' }
  if (certificate?.status === 'certified') return { title: 'Your certificate is ready', detail: 'Your academy certificate has been issued. View your credential and verification details.', to: '/certificates', label: 'View certificate' }
  const pendingAssessment = assessments.find((assessment) => ['quiz', 'domain_assessment'].includes(assessment.type) && !attempts.some((attempt) => attempt.assessment_id === assessment.id && attempt.status === 'graded' && attempt.score >= assessment.pass_mark))
  if (pendingAssessment) {
    const attempt = attempts.find((row) => row.assessment_id === pendingAssessment.id)
    return { title: attempt?.status === 'submitted' ? 'Your assessment is awaiting review' : pendingAssessment.title, detail: 'Assessments are separate from lesson completion. Submit your answers and review the result before moving on.', to: `/quiz/${pendingAssessment.id}`, label: attempt?.status === 'submitted' ? 'View assessment status' : 'Open assessment' }
  }
  if (capstone?.status === 'remediation' || capstone?.status === 'failed') return { title: 'Your capstone needs revision', detail: 'Review the panel feedback and prepare a revised submission.', to: '/capstone', label: 'Review capstone' }
  if (capstone) return { title: capstone.status === 'passed' ? 'Your capstone has been approved' : 'Your capstone is with the review team', detail: 'Track the review outcome and certificate issuance in your credentials area.', to: '/capstone', label: 'View review status' }
  if (labs.some((lab) => !['graded', 'passed'].includes(latest.get(`lab:${lab.id}`)?.status))) return { title: 'Your practical work is awaiting review', detail: 'Your instructor will review your submissions. You can check feedback and attend scheduled sessions while you wait.', to: '/lab-workspace', label: 'View submissions' }
  return { title: 'Review your capstone brief', detail: 'Check the published brief and requirements. The review team makes the final certification decision.', to: '/capstone', label: 'Open capstone' }
}
