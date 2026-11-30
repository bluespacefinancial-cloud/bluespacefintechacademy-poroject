import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle, ChevronRight, Lock } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/backend'
import toast from 'react-hot-toast'
import { curriculumForTrack, learningJourney } from '../lib/academyFlow'

const STAGE_LABELS = {
  foundations: 'Foundations',
  domain_immersion: 'Domain Immersion',
  live_projects: 'Live Projects',
  certification: 'Certification',
}

const formatTime = (minutes) => {
  if (!minutes) return '0 min'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export default function MyLearning() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [modules, setModules] = useState([])
  const [lessons, setLessons] = useState([])
  const [activeModuleId, setActiveModuleId] = useState(null)
  const moduleDetailRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState({})


  useEffect(() => {
    loadData()
  }, [user?.id])


  const loadData = async () => {
    try {
      if (!user?.id) {
        setLoading(false)
        return
      }
      const { data: enrolments, error: enrolmentError } = await api
        .from('enrolments')
        .select('cohort_id, track, squad_id')
        .eq('user_id', user.id)
        .in('status', ['enrolled', 'active', 'completed'])
        .order('created_at', { ascending: false }).limit(1)
      if (enrolmentError) throw enrolmentError
      if (!enrolments || enrolments.length === 0) {
        setLoading(false)
        return
      }
      const enrolment = enrolments[0]
      const { data: allModules, error: modulesError } = await api
        .from('modules')
        .select('*')
        .eq('cohort_id', enrolment.cohort_id)
        .eq('is_published', true)
        .order('week_start', { ascending: true })
      if (modulesError) throw modulesError
      const modulesData = curriculumForTrack(allModules || [], enrolment.track)
      setModules(modulesData)
      const moduleIds = modulesData?.map(m => m.id) || []
      let loadedLessons = []
      const loadedProgressMap = {}
      if (moduleIds.length > 0) {
        const { data: lessonsData, error: lessonsError } = await api
          .from('lessons')
          .select('*')
          .in('module_id', moduleIds)
          .order('module_id', { ascending: true })
          .order('order_index', { ascending: true })
        if (lessonsError) throw lessonsError
        loadedLessons = lessonsData || []
        setLessons(loadedLessons)
        const lessonIds = loadedLessons.map(l => l.id)
        const { data: progressData, error: progressError } = await api
          .from('lesson_progress')
          .select('*')
          .eq('user_id', user.id)
          .in('lesson_id', lessonIds.length ? lessonIds : [-1])
        if (progressError) throw progressError
        progressData?.forEach(p => {
          loadedProgressMap[p.lesson_id] = p
        })
        setProgress(loadedProgressMap)

      }
      const firstIncompleteModule = (modulesData || []).find(m => {
        const modLessons = loadedLessons.filter(l => l.module_id === m.id)
        return modLessons.some(l => !loadedProgressMap[l.id]?.is_completed)
      })
      const targetModuleId = firstIncompleteModule?.id || (modulesData?.[0]?.id || null)
      setActiveModuleId(targetModuleId)
      setLoading(false)
    } catch (err) {
      setError(err.message || 'Unable to load your learning path')
      setLoading(false)
    }
  }

  const journey = learningJourney(modules, lessons, Object.values(progress))
  const moduleLocked = (module) => journey.find((item) => item.id === module?.id)?.locked || false

  const currentModule = modules.find(m => m.id === activeModuleId) || modules[0] || null
  const currentModuleLessons = currentModule ? lessons.filter(l => l.module_id === currentModule.id) : []
  const nextIncompleteLesson = currentModuleLessons.find(l => !progress[l.id]?.is_completed)

  const handleOpenModule = (module) => {
    const modIdx = modules.findIndex(m => m.id === module.id)
    if (moduleLocked(module, modIdx)) {
      toast.error('Complete the earlier modules in your learning path first')
      return
    }
    setActiveModuleId(module.id)
    window.requestAnimationFrame(() => moduleDetailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const handleStartModule = () => {
    if (!currentModule) return
    const firstLesson = nextIncompleteLesson || currentModuleLessons[0]
    if (firstLesson) navigate(`/lesson/${firstLesson.id}`)
  }

  const handleLessonClick = (lesson) => {
    const modIdx = modules.findIndex(m => m.id === lesson.module_id)
    if (moduleLocked(modules[modIdx], modIdx)) return
    const priorLessons = lessons.filter(l => l.module_id === lesson.module_id && l.order_index < lesson.order_index)
    const priorIncomplete = priorLessons.some(l => !progress[l.id]?.is_completed)
    if (priorIncomplete) {
      toast.error('Complete the previous lesson first')
      return
    }
    navigate(`/lesson/${lesson.id}`)
  }

  if (error) return <div role="alert" className="rounded-xl border border-red-200 p-5 text-sm text-red-700 dark:text-red-300">{error}<Button variant="outline" className="ml-3" onClick={() => window.location.reload()}>Try again</Button></div>

  if (loading) return <p role="status" className="py-16 text-center text-sm text-muted-foreground">Loading your learning path…</p>
  const completed = lessons.filter((lesson) => progress[lesson.id]?.is_completed).length
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-bold tracking-tight text-foreground">Learning path</h1><p className="mt-2 text-sm text-muted-foreground">Your published cohort curriculum, in order. Quizzes and practical work are reviewed separately.</p></div><Button variant="outline" onClick={() => navigate('/dashboard')}>Back to overview</Button></div>
    {modules.length === 0 ? <Card><CardContent className="space-y-3 p-8"><h2 className="text-base font-semibold text-foreground">Your learning path is being prepared</h2><p className="text-sm text-muted-foreground">Your academy team will assign your cohort and publish content for your track. Check the overview for your current setup status.</p></CardContent></Card> : <>
      <Card><CardContent className="p-5"><div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold text-foreground">Lesson completion</span><span className="text-muted-foreground">{completed} of {lessons.length}</span></div><progress aria-label="Overall lesson completion" max={lessons.length || 1} value={completed} className="mt-3 h-2 w-full accent-slate-600" /></CardContent></Card>
      <section aria-labelledby="course-modules-heading"><h2 id="course-modules-heading" className="mb-4 text-base font-semibold text-foreground">Course modules</h2><ol className="grid gap-3 md:grid-cols-2">
        {journey.map((module, index) => <li key={module.id}><button type="button" onClick={() => handleOpenModule(module)} disabled={module.locked} aria-pressed={module.id === activeModuleId} className={`flex h-full w-full items-start gap-4 rounded-lg border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${module.id === activeModuleId ? 'border-slate-500 bg-muted' : 'border-border bg-card hover:bg-muted'} disabled:cursor-not-allowed disabled:opacity-60`}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border text-sm font-semibold text-foreground">{module.locked ? <Lock size={15} aria-label="Locked" /> : module.done ? <CheckCircle size={16} aria-label="Complete" /> : index + 1}</span>
          <span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">{STAGE_LABELS[module.stage] || module.stage} · Week {module.week_start}{module.week_end !== module.week_start ? `–${module.week_end}` : ''}</span><span className="mt-2 block text-sm font-semibold leading-relaxed text-foreground">{module.title}</span><span className="mt-3 block text-xs text-muted-foreground">{module.completed} of {module.lessons.length} lessons · {module.locked ? 'Complete earlier modules to unlock' : module.done ? 'Completed' : module.completed ? 'In progress' : 'Not started'}</span><progress aria-label={`${module.title} completion`} max="100" value={module.percent} className="mt-3 h-1.5 w-full accent-slate-600" /></span>
        </button></li>)}
      </ol></section>
      {currentModule && <section ref={moduleDetailRef} id="module-detail" className="scroll-mt-24 space-y-4 border-t border-border pt-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-foreground">{currentModule.title}</h2><p className="mt-1 text-sm text-muted-foreground">{STAGE_LABELS[currentModule.stage]}{currentModule.domain ? ` · ${currentModule.domain}` : ''}</p></div><Button onClick={handleStartModule} disabled={!currentModuleLessons.length || moduleLocked(currentModule)}>Continue module</Button></div><ol className="divide-y divide-border rounded-lg border border-border bg-card">{currentModuleLessons.map((lesson, index) => {
        const locked = moduleLocked(currentModule) || currentModuleLessons.slice(0, index).some((row) => !progress[row.id]?.is_completed)
        return <li key={lesson.id}><button type="button" onClick={() => handleLessonClick(lesson)} disabled={locked} className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"><span><span className="block text-sm font-medium text-foreground">{index + 1}. {lesson.title}</span><span className="mt-1 block text-xs text-muted-foreground">{lesson.type?.replaceAll('_', ' ')} · {formatTime(lesson.duration_minutes)} · {progress[lesson.id]?.is_completed ? 'Completed' : locked ? 'Complete earlier lessons first' : 'Ready to start'}</span></span>{locked ? <Lock size={16} /> : progress[lesson.id]?.is_completed ? <CheckCircle size={16} /> : <ChevronRight size={16} />}</button></li>
      })}</ol>{!currentModuleLessons.length && <p className="text-sm text-muted-foreground">The teaching team has not added lessons to this module yet.</p>}</section>}
    </>}
  </div>
}
