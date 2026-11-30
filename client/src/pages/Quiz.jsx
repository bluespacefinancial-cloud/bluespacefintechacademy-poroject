import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle, Save, Send } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Badge } from '../components/ui/badge'
import { Skeleton } from '../components/ui/skeleton'
import { api } from '../lib/backend'
import { getCurrentProfile } from '../lib/profile'

export default function Quiz() {
  const { assessmentId } = useParams()
  const [assessment, setAssessment] = useState(null)
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState({})
  const [attempt, setAttempt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const profile = await getCurrentProfile()
        const [{ data: assessmentRow, error: assessmentError }, { data: questionRows, error: questionsError }, { data: attempts, error: attemptsError }] = await Promise.all([
          api.from('assessments').select('*').eq('id', assessmentId).single(),
          // correct_answer is intentionally not selectable by students; see
          // lms/database/08_column_grants.sql.
          api.from('assessment_questions').select('id, assessment_id, prompt, question_type, options, points, order_index').eq('assessment_id', assessmentId).order('order_index'),
          api.from('assessment_attempts').select('*').eq('assessment_id', assessmentId).eq('user_id', profile.id).order('started_at', { ascending: false }).limit(1),
        ])
        for (const queryError of [assessmentError, questionsError, attemptsError]) if (queryError) throw queryError
        const current = attempts?.[0]
        setAssessment(assessmentRow); setQuestions(questionRows || []); setAttempt(current || null); setAnswers(current?.answers || {})
      } catch (loadError) { setError(loadError.message || 'Unable to load quiz') } finally { setLoading(false) }
    }
    load()
  }, [assessmentId])

  const saveAttempt = async (status = 'in_progress') => {
    if (attempt && attempt.status !== 'in_progress') throw new Error('This attempt has already been submitted.')
    if (!questions.length) throw new Error('This assessment does not have any published questions.')
    const profile = await getCurrentProfile()
    const payload = { assessment_id: Number(assessmentId), user_id: profile.id, answers, status, submitted_at: status === 'submitted' ? new Date().toISOString() : null }
    const query = attempt
      ? api.from('assessment_attempts').update(payload).eq('id', attempt.id).eq('status', 'in_progress').select().single()
      : api.from('assessment_attempts').insert(payload).select().single()
    const { data, error: saveError } = await query
    if (saveError) throw saveError
    setAttempt(data); return data
  }

  const submit = async () => {
    const answered = questions.filter((question) => {
      const value = answers[question.id]
      return Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.trim() !== ''
    }).length
    if (answered < questions.length) {
      setError(`Answer all ${questions.length} questions before submitting. ${answered} answered so far.`)
      return
    }
    setSaving(true); setError(''); setMessage('')
    try { await saveAttempt('submitted'); setMessage('Quiz submitted. Your result will appear after grading.') }
    catch (submitError) { setError(submitError.message || 'Unable to submit quiz') } finally { setSaving(false) }
  }

  const saveDraft = async () => {
    setSaving(true); setError(''); setMessage('')
    try { await saveAttempt(); setMessage('Your progress has been saved.') }
    catch (saveError) { setError(saveError.message || 'Unable to save progress') }
    finally { setSaving(false) }
  }

  const answer = (questionId, value) => setAnswers((current) => ({ ...current, [questionId]: value }))
  return (
    <div className="w-full space-y-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{assessment?.title || 'Quiz'}</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Complete the assessment and submit when ready.</p>
      </div>
      {error && <p role="alert" className="mb-4 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-md bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-900/50 p-3 text-sm text-slate-700 dark:text-slate-300">{message}</p>}
      {loading ? (
        <div className="max-w-3xl space-y-4 py-10">
          <Skeleton className="h-8 w-3/4" variant="text" />
          <Skeleton className="h-4 w-1/2" variant="text" />
          <Card className="dark:border-gray-800 animate-pulse">
            <CardContent className="flex items-center justify-between p-4">
              <Skeleton className="h-4 w-1/3" variant="text" />
              <Skeleton className="h-8 w-20" variant="rect" />
            </CardContent>
          </Card>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Card key={i} className="animate-pulse cursor-pointer hover:border-brand-200 dark:hover:border-gray-700 transition-colors duration-150">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="h-8 w-8 rounded-md bg-muted animate-pulse shrink-0" />
                    <div className="flex-1 min-w-0">
                      <Skeleton className="h-4 w-3/4" variant="text" />
                      <Skeleton className="h-3 w-1/3" variant="text" />
                    </div>
                  </div>
                  <Button size="sm" variant="outline" disabled />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <div className="max-w-3xl space-y-4">
          {attempt?.status === 'graded' && (
            <Card className="dark:border-gray-800">
              <CardContent className="flex items-center justify-between p-4">
                <span className="text-sm font-medium text-gray-900 dark:text-white">Result</span>
                <Badge variant={attempt.score >= (assessment?.pass_mark ?? 70) ? 'secondary' : 'outline'}>
                  {attempt.score}%
                </Badge>
              </CardContent>
            </Card>
          )}
          {attempt?.status === 'graded' && attempt.score < (assessment?.pass_mark ?? 70) && <div className="space-y-3 rounded-lg border border-border p-4"><p className="text-sm text-muted-foreground">Your score is below the pass mark. Review the learning material before trying again. Your previous result will be retained.</p><Button onClick={() => { setAttempt(null); setAnswers({}); setMessage('A new attempt will be created when you save or submit.'); }}>Start another attempt</Button></div>}
          {questions.map((question, index) => (
            <Card key={question.id} className="dark:border-gray-800">
              <CardHeader>
                <CardTitle className="text-sm">{index + 1}. {question.prompt}</CardTitle>
              </CardHeader>
              <CardContent>
                {question.question_type === 'short_answer' ? (
                  <Input
                    value={answers[question.id] || ''}
                    onChange={(event) => answer(question.id, event.target.value)}
                    disabled={attempt?.status === 'submitted' || attempt?.status === 'graded'}
                  />
                ) : (
                  <div className="space-y-2">
                    {(question.options || []).map((option) => (
                      <label
                        key={option}
                        className="flex cursor-pointer items-center gap-2 rounded border border-gray-200 dark:border-gray-800 p-3 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-850/60"
                      >
                        <input
                          type={question.question_type === 'multiple_choice' ? 'checkbox' : 'radio'}
                          name={`question-${question.id}`}
                          checked={
                            question.question_type === 'multiple_choice'
                              ? (answers[question.id] || []).includes(option)
                              : answers[question.id] === option
                          }
                          onChange={() =>
                            answer(
                              question.id,
                              question.question_type === 'multiple_choice'
                                ? (answers[question.id] || []).includes(option)
                                  ? answers[question.id].filter((item) => item !== option)
                                  : [...(answers[question.id] || []), option]
                                : option
                            )
                          }
                          disabled={attempt?.status === 'submitted' || attempt?.status === 'graded'}
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
          {questions.length === 0 && (
            <Card className="dark:border-gray-800">
              <CardContent className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                No questions have been published for this assessment.
              </CardContent>
            </Card>
          )}
          {attempt?.status !== 'submitted' && attempt?.status !== 'graded' && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={saveDraft} disabled={saving || !questions.length}>
                <Save size={14} className="mr-2" />
                Save progress
              </Button>
              <Button onClick={submit} disabled={saving || !questions.length}>
                <Send size={14} className="mr-2" />
                {saving ? 'Submitting...' : 'Submit quiz'}
              </Button>
            </div>
          )}
          <p className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <CheckCircle size={14} /> Pass mark: {assessment?.pass_mark ?? 70}%
          </p>
        </div>
      )}
    </div>
  )
}
