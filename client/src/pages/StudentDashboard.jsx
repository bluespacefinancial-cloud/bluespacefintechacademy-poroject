import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PropTypes from 'prop-types'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { api } from '../lib/backend'
import { getCurrentProfile } from '../lib/profile'
import WelcomeGuide from '../components/WelcomeGuide'
import DashboardHeader from '../components/dashboard/DashboardHeader'
import { getDeadlineInfo } from '../lib/deadlines'
import { curriculumForTrack, learningJourney, latestSubmissions, studentNextAction } from '../lib/academyFlow'

const initialData = {
  profile: null,
  cohort: null,
  enrolment: null,
  modules: [],
  lessons: [],
  progress: [],
  labs: [],
  submissions: [],
  attendance: [],
  squad: null,
  members: [],
  liveClasses: [],
}

export default function StudentDashboard({ user }) {
  const [data, setData] = useState(initialData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tourOpen, setTourOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const profile = await getCurrentProfile()
        if (!profile) throw new Error('Your academy profile could not be found.')
        const { data: enrolment, error: enrolmentError } = await api
          .from('enrolments')
          .select('cohort_id, track, squad_id, status')
          .eq('user_id', profile.id)
          .in('status', ['enrolled', 'active', 'completed'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (enrolmentError) throw enrolmentError
        if (!enrolment?.cohort_id) {
          if (!cancelled) setData({ ...initialData, profile })
          return
        }

        const [
          { data: cohort, error: cohortError },
          { data: modules, error: modulesError },
          { data: squad, error: squadError },
          { data: attendance, error: attendanceError },
          { data: submissions, error: submissionsError },
          { data: liveClasses, error: liveClassesError },
        ] = await Promise.all([
          api.from('cohorts').select('id, name, start_date, end_date').eq('id', enrolment.cohort_id).single(),
          api.from('modules').select('*').eq('cohort_id', enrolment.cohort_id).eq('is_published', true).order('week_start'),
          enrolment.squad_id ? api.from('squads').select('*').eq('id', enrolment.squad_id).single() : Promise.resolve({ data: null, error: null }),
          api.from('live_class_attendance').select('status, live_class_id').eq('user_id', profile.id),
          api.from('submissions').select('id, lab_id, assessment_id, score, status, submitted_at, feedback').eq('user_id', profile.id).order('submitted_at', { ascending: false }),
          api.from('live_classes').select('id, title, description, starts_at, ends_at, meet_url, status, is_offline, venue').eq('cohort_id', enrolment.cohort_id).eq('status', 'scheduled').gte('ends_at', new Date().toISOString()).order('starts_at', { ascending: true }).limit(2),
        ])
        if (cohortError) throw cohortError
        if (modulesError) throw modulesError
        if (squadError) throw squadError
        if (attendanceError) throw attendanceError
        if (submissionsError) throw submissionsError
        if (liveClassesError) throw liveClassesError

        const trackModules = curriculumForTrack(modules || [], enrolment.track)
        const moduleIds = trackModules.map((m) => m.id)
        const { data: lessons, error: lessonsError } = moduleIds.length
          ? await api.from('lessons').select('*').in('module_id', moduleIds).order('order_index')
          : { data: [], error: null }
        if (lessonsError) throw lessonsError

        const [{ data: certificates, error: certificateError }, { data: assessments, error: assessmentError }] = await Promise.all([
          api.from('certifications').select('id, status').eq('user_id', profile.id).eq('cohort_id', enrolment.cohort_id).eq('track', enrolment.track).is('partner_course_id', null),
          moduleIds.length ? api.from('assessments').select('id, title, type, pass_mark, due_date').in('module_id', moduleIds).eq('is_published', true) : Promise.resolve({ data: [], error: null }),
        ])
        if (certificateError || assessmentError) throw certificateError || assessmentError
        const { data: attempts, error: attemptsError } = await api.from('assessment_attempts').select('id, assessment_id, score, status, started_at').eq('user_id', profile.id).order('started_at', { ascending: false })
        if (attemptsError) throw attemptsError
        const lessonIds = (lessons || []).map((l) => l.id)
        const [
          { data: progress, error: progressError },
          { data: labs, error: labsError },
        ] = await Promise.all([
          lessonIds.length ? api.from('lesson_progress').select('*').eq('user_id', profile.id).in('lesson_id', lessonIds) : Promise.resolve({ data: [], error: null }),
          lessonIds.length ? api.from('labs').select('id, lesson_id, title, due_date, max_score').in('lesson_id', lessonIds) : Promise.resolve({ data: [], error: null }),
        ])
        if (progressError) throw progressError
        if (labsError) throw labsError

        let members = []
        if (enrolment.squad_id) {
          const { data: memberEnrolments, error: membersError } = await api
            .from('enrolments')
            .select('user_id, track')
            .eq('squad_id', enrolment.squad_id)
          if (membersError) throw membersError
          const memberIds = (memberEnrolments || []).map((m) => m.user_id)
          if (memberIds.length) {
            const { data: profiles, error: profilesError } = await api.from('users').select('id, name, type').in('id', memberIds)
            if (profilesError) throw profilesError
            const tracks = new Map((memberEnrolments || []).map((m) => [m.user_id, m.track]))
            members = (profiles || []).map((p) => ({ ...p, track: tracks.get(p.id) }))
          }
        }

        if (!cancelled) {
          setData({
            profile,
            cohort,
            enrolment,
            modules: trackModules,
            lessons: lessons || [],
            progress: progress || [],
            labs: labs || [],
            submissions: submissions || [],
            attendance: attendance || [],
            squad,
            members,
            liveClasses: liveClasses || [],
            certificates: certificates || [],
            assessments: assessments || [],
            attempts: attempts || [],
          })
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || 'Unable to load your learning dashboard')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  if (loading) return <div role="status" className="py-20 text-center text-sm text-muted-foreground">Loading your academy workspace…</div>
  if (error) return <div role="alert" className="rounded-xl border border-red-200 p-5 text-sm text-red-700 dark:text-red-300">{error}<Button variant="outline" className="ml-3" onClick={() => window.location.reload()}>Try again</Button></div>

  const journey = learningJourney(data.modules, data.lessons, data.progress)
  const completed = journey.reduce((total, module) => total + module.completed, 0)
  const total = data.lessons.length
  const percent = total ? Math.round(completed / total * 100) : 0
  const latest = latestSubmissions(data.submissions)
  const certificate = data.certificates?.find((row) => row.status === 'certified')
  const capstoneIds = new Set((data.assessments || []).filter((row) => row.type === 'capstone').map((row) => row.id))
  const capstone = data.submissions.find((row) => capstoneIds.has(row.assessment_id))
  const next = studentNextAction({ enrolled: Boolean(data.cohort), journey, labs: data.labs, submissions: data.submissions, certificate, capstone, assessments: data.assessments, attempts: data.attempts })
  const activeTasks = data.labs.filter((lab) => !['graded', 'passed'].includes(latest.get(`lab:${lab.id}`)?.status)).sort((a, b) => {
    const revision = (lab) => latest.get(`lab:${lab.id}`)?.status === 'remediation' ? 0 : 1
    return revision(a) - revision(b) || new Date(a.due_date || '9999-01-01') - new Date(b.due_date || '9999-01-01')
  })
  const stages = [
    { title: 'Admission', detail: 'Academy access approved', done: true },
    { title: 'Cohort & track', detail: data.cohort ? `${data.cohort.name} · ${data.enrolment.track}` : 'Awaiting assignment', done: Boolean(data.cohort) },
    { title: 'Learn & practice', detail: `${completed} of ${total} lessons complete`, done: total > 0 && completed === total && data.labs.every((lab) => ['graded', 'passed'].includes(latest.get(`lab:${lab.id}`)?.status)) && (data.assessments || []).filter((row) => ['quiz', 'domain_assessment'].includes(row.type)).every((assessment) => data.attempts?.some((attempt) => attempt.assessment_id === assessment.id && attempt.status === 'graded' && attempt.score >= assessment.pass_mark)) },
    { title: 'Capstone review', detail: capstone ? capstone.status.replaceAll('_', ' ') : 'Brief and submission', done: capstone?.status === 'passed' },
    { title: 'Certification', detail: certificate ? 'Certificate issued' : 'Staff approval required', done: Boolean(certificate) },
  ]
  const currentStage = stages.findIndex((stage) => !stage.done)
  return (
    <div className="space-y-6">
      <DashboardHeader dataTour="student-header" title="My academy" subtitle={`Welcome, ${data.profile?.name || user?.name || 'Fellow'}. Your next steps, deadlines and feedback in one place.`} onStartTour={() => setTourOpen(true)} />
      <section aria-label="Your academy journey" className="rounded-xl border border-border bg-card p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Your academy journey</h2><Link className="text-sm text-deep-600 underline-offset-4 hover:underline dark:text-deep-300" to="/progress">View progress</Link></div>
        <ol className="grid grid-cols-2 gap-4 xl:grid-cols-5">
          {stages.map((stage, index) => <li key={stage.title} aria-current={index === currentStage ? 'step' : undefined} className="flex gap-3">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${stage.done ? 'border-deep-600 bg-deep-600 text-white' : index === currentStage ? 'border-deep-400 text-deep-600 dark:text-deep-300' : 'border-border text-muted-foreground'}`}>{stage.done ? <CheckCircle2 size={15} aria-label="Complete" /> : index + 1}</span>
            <div><p className="text-sm font-semibold text-foreground">{stage.title}</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{stage.detail}</p></div>
          </li>)}
        </ol>
      </section>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card data-tour="student-resume" className="border-border shadow-none lg:col-span-2">
          <CardContent className="p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your next step</p>
            <h2 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">{next.title}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{next.detail}</p>
            <Button asChild className="mt-5"><Link to={next.to}>{next.label}<ArrowRight size={16} className="ml-2" /></Link></Button>
            {total > 0 && <div className="mt-7 border-t border-border pt-5"><div className="mb-2 flex justify-between text-sm"><span className="text-muted-foreground">Lesson completion</span><span className="font-semibold text-foreground">{percent}%</span></div><progress aria-label="Lesson completion" max="100" value={percent} className="h-2 w-full accent-deep-600" /><p className="mt-2 text-xs text-muted-foreground">{completed} of {total} lessons · assessments and practical work are reviewed separately</p></div>}
          </CardContent>
        </Card>
        <Card className="border-border shadow-none"><CardHeader><CardTitle className="text-base">Next live session</CardTitle></CardHeader><CardContent>
          {data.liveClasses[0] ? <><p className="font-semibold text-foreground">{data.liveClasses[0].title}</p><p className="mt-2 text-sm text-muted-foreground">{new Date(data.liveClasses[0].starts_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p><p className="mt-2 text-xs text-muted-foreground">{data.liveClasses[0].is_offline ? data.liveClasses[0].venue || 'Venue to be confirmed' : 'Online session'}</p></> : <p className="text-sm leading-relaxed text-muted-foreground">No upcoming session has been scheduled. Check back for updates from your teaching team.</p>}
          <Button asChild variant="outline" className="mt-5 w-full"><Link to="/live-classes">View schedule</Link></Button><Link to="/mentor-clinics" className="mt-4 block text-sm text-deep-600 hover:underline dark:text-deep-300">Book a mentor clinic</Link>
        </CardContent></Card>
      </div>
      {(data.assessments || []).some((row) => ['quiz', 'domain_assessment'].includes(row.type)) && <Card id="assessments" className="border-border shadow-none"><CardHeader><CardTitle className="text-base">Assessments</CardTitle><p className="text-sm text-muted-foreground">Complete the published quizzes for your track. Your instructor records the final result.</p></CardHeader><CardContent><ul className="divide-y divide-border">{data.assessments.filter((row) => ['quiz', 'domain_assessment'].includes(row.type)).map((assessment) => {
        const attempt = data.attempts?.find((row) => row.assessment_id === assessment.id)
        const label = !attempt ? 'Not started' : attempt.status === 'graded' ? `${attempt.score}% · ${attempt.score >= assessment.pass_mark ? 'Passed' : 'Retry available'}` : attempt.status === 'submitted' ? 'Awaiting review' : 'Draft saved'
        return <li key={assessment.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0"><div><p className="text-sm font-semibold text-foreground">{assessment.title}</p><p className="mt-1 text-xs text-muted-foreground">{label} · Pass mark {assessment.pass_mark}%</p></div><Button asChild variant="outline" size="sm"><Link to={`/quiz/${assessment.id}`}>{attempt ? 'View assessment' : 'Start assessment'}</Link></Button></li>
      })}</ul></CardContent></Card>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card data-tour="student-tasks" className="border-border shadow-none lg:col-span-2"><CardHeader><CardTitle className="text-base">Practical work & feedback</CardTitle><p className="text-sm text-muted-foreground">Revisions first, then upcoming deadlines. Submitted work stays visible until reviewed.</p></CardHeader><CardContent>
          {activeTasks.length ? <ul className="divide-y divide-border">{activeTasks.slice(0, 5).map((lab) => {
            const submission = latest.get(`lab:${lab.id}`)
            const deadline = getDeadlineInfo(lab.due_date)
            const status = submission?.status === 'remediation' ? 'Changes requested' : submission?.status === 'submitted' ? 'Awaiting review' : 'To submit'
            return <li key={lab.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0"><div className="min-w-0"><p className="text-sm font-semibold text-foreground">{lab.title}</p><p className="mt-1 text-xs text-muted-foreground">{status}{deadline ? ` · ${deadline.label}` : ''}</p>{submission?.feedback && <p className="mt-2 max-w-xl text-sm text-muted-foreground">{submission.feedback}</p>}</div><Button asChild variant="outline" size="sm"><Link to={`/lab-workspace?lab=${lab.id}`}>{submission ? 'View feedback' : 'Open lab'}</Link></Button></li>
          })}</ul> : <p className="py-4 text-sm text-muted-foreground">{data.labs.length ? 'All published labs have been reviewed. Continue with your next academy step.' : 'Your teaching team has not published any labs for your learning path yet.'}</p>}
          <Link to="/lab-workspace" className="mt-4 inline-block text-sm text-deep-600 hover:underline dark:text-deep-300">View all practical work →</Link>
        </CardContent></Card>
        <Card data-tour="student-squad" className="border-border shadow-none"><CardHeader><CardTitle className="text-base">Your cohort workspace</CardTitle></CardHeader><CardContent className="space-y-4">
          <div><p className="text-sm font-semibold text-foreground">{data.squad?.name || 'Squad assignment pending'}</p><p className="mt-1 text-sm text-muted-foreground">{data.squad ? `${data.members.length} members · project work and peer feedback` : 'Your academy team will organise your project squad.'}</p></div>
          <Button asChild variant="outline" className="w-full"><Link to="/my-squad">Open squad workspace</Link></Button>
          <div className="space-y-3 border-t border-border pt-4"><Link className="block text-sm text-foreground hover:underline" to="/announcements">Academy announcements</Link><Link className="block text-sm text-foreground hover:underline" to="/partner-catalog">Explore optional partner courses</Link><Link className="block text-sm text-foreground hover:underline" to="/certificates">Certificates & credentials</Link></div>
        </CardContent></Card>
      </div>
      <WelcomeGuide role="Student" forceOpen={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  )
}
StudentDashboard.propTypes = { user: PropTypes.object }
