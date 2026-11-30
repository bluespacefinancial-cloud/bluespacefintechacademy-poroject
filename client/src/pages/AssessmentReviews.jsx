import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/backend'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import DashboardHeader from '../components/dashboard/DashboardHeader'

export default function AssessmentReviews() {
  const [attempts, setAttempts] = useState([])
  const [questions, setQuestions] = useState([])
  const [selected, setSelected] = useState(null)
  const [score, setScore] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    api.from('assessment_attempts').select('id, assessment_id, user_id, answers, score, status, submitted_at, assessments(title, pass_mark), users(name)').in('status', ['submitted', 'graded']).order('submitted_at', { ascending: true }).then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError(loadError.message)
      else setAttempts(data || [])
      setLoading(false)
    })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!selected) return
    let active = true
    api.from('assessment_questions').select('id, prompt, points').eq('assessment_id', selected.assessment_id).order('order_index').then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError(loadError.message)
      else setQuestions(data || [])
    })
    return () => { active = false }
  }, [selected])
  const save = async (event) => {
    event.preventDefault()
    if (!selected || score === '' || !Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 100) return
    setSaving(true); setError(''); setMessage('')
    try {
      const { data, error: saveError } = await api.from('assessment_attempts').update({ score: Number(score), status: 'graded', graded_at: new Date().toISOString() }).eq('id', selected.id).eq('status', 'submitted').select('id, score, status, graded_at').single()
      if (saveError) throw saveError
      setAttempts((rows) => rows.map((row) => row.id === data.id ? { ...row, ...data } : row))
      setSelected(null); setQuestions([]); setMessage('Result recorded. The learner can now view their score in the assessment.')
    } catch (saveError) { setError(saveError.message || 'Unable to record result. Refresh to check whether this attempt was already reviewed.') }
    finally { setSaving(false) }
  }
  return <div className="space-y-6">
    <DashboardHeader title="Quiz reviews" subtitle="Review submitted answers and record a percentage score. Oldest submissions appear first." actions={<Button asChild variant="outline"><Link to="/quiz-management">Quiz authoring</Link></Button>} />
    {error && <p role="alert" className="rounded-lg border border-red-200 p-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
    {message && <p role="status" className="rounded-lg border border-border p-4 text-sm text-foreground">{message}</p>}
    {loading ? <p role="status" className="text-sm text-muted-foreground">Loading quiz submissions…</p> : <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="text-base">Submission queue</CardTitle></CardHeader><CardContent>
        {!attempts.length && <p className="text-sm text-muted-foreground">No quiz submissions yet. Submitted attempts will appear here.</p>}
        <ul className="divide-y divide-border">{attempts.map((attempt) => <li key={attempt.id} className="flex items-center justify-between gap-3 py-4 first:pt-0"><div><p className="text-sm font-semibold text-foreground">{attempt.assessments?.title || 'Assessment'}</p><p className="mt-1 text-sm text-muted-foreground">{attempt.users?.name || `Learner ${attempt.user_id}`} · {attempt.status === 'graded' ? `${attempt.score}% · reviewed` : 'Awaiting review'}</p></div><Button variant="outline" size="sm" disabled={saving} onClick={() => { setSelected(attempt); setQuestions([]); setScore(attempt.score ?? ''); setError(''); setMessage('') }}>{attempt.status === 'graded' ? 'View result' : 'Review'}</Button></li>)}</ul>
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">{selected ? selected.assessments?.title || 'Review attempt' : 'Select a submission'}</CardTitle></CardHeader><CardContent>
        {!selected ? <p className="text-sm text-muted-foreground">Choose an attempt to read the learner’s answers and record the result.</p> : <form onSubmit={save} className="space-y-5">
          {questions.map((question, index) => <div key={question.id} className="border-b border-border pb-4"><p className="text-sm font-semibold text-foreground">{index + 1}. {question.prompt}</p><p className="mt-1 text-xs text-muted-foreground">{question.points} points</p><p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{Array.isArray(selected.answers[question.id]) ? selected.answers[question.id].join(', ') || 'No answer' : String(selected.answers[question.id] || 'No answer')}</p></div>)}
          <p className="text-sm text-muted-foreground">Pass mark: {selected.assessments?.pass_mark ?? 70}%. Use the assessment rubric to record the final percentage.</p>
          <label className="block space-y-2 text-sm font-medium text-foreground"><span>Final score (%)</span><Input required type="number" min="0" max="100" step="1" value={score} disabled={selected.status === 'graded' || saving} onChange={(event) => setScore(event.target.value)} /></label>
          {selected.status === 'submitted' && <Button disabled={saving || !questions.length} type="submit">{saving ? 'Recording…' : 'Record result'}</Button>}
        </form>}
      </CardContent></Card>
    </div>}
  </div>
}
