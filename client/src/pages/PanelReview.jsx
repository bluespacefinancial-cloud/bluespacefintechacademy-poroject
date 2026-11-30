/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from 'react'
import { ClipboardList, FileText } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Input } from '../components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select'
import { api } from '../lib/backend'

const label = { submitted: 'Pending review', graded: 'Reviewed', passed: 'Approved', failed: 'Rejected', remediation: 'Remediation' }

export default function PanelReview() {
  const [submissions, setSubmissions] = useState([])
  const [selected, setSelected] = useState(null)
  const [score, setScore] = useState('')
  const [feedback, setFeedback] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [issuing, setIssuing] = useState(false)
  const [issued, setIssued] = useState(false)

  const load = async () => {
    const [{ data, error: submissionError }, { data: users, error: usersError }, { data: assessments, error: assessmentError }] = await Promise.all([
      api.from('submissions').select('*').not('assessment_id', 'is', null).order('submitted_at', { ascending: false }),
      api.from('users').select('id, name, email'),
      api.from('assessments').select('id, title').eq('type', 'capstone'),
    ])
    if (submissionError) throw submissionError
    if (usersError) throw usersError
    if (assessmentError) throw assessmentError
    const userMap = new Map((users || []).map((user) => [user.id, user]))
    const assessmentMap = new Map((assessments || []).map((assessment) => [assessment.id, assessment.title]))
    setSubmissions((data || []).filter((item) => assessmentMap.has(item.assessment_id)).map((item) => ({ ...item, fellow: userMap.get(item.user_id), title: assessmentMap.get(item.assessment_id) || 'Assessment submission' })))
  }
  useEffect(() => { load().catch((loadError) => setError(loadError.message || 'Unable to load reviews')).finally(() => setLoading(false)) }, [])

  const choose = (submission) => { setSelected(submission); setScore(submission.score ?? ''); setFeedback(submission.feedback || '') }
  const save = async (status) => {
    if (!selected || score === '' || !Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 100) { setError('Enter a score before saving the review'); return }
    const { data, error: updateError } = await api.from('submissions').update({ score: Number(score), feedback: feedback.trim() || null, status, graded_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', selected.id).select().single()
    if (updateError) { setError(updateError.message); return }
    setSubmissions((current) => current.map((item) => item.id === selected.id ? { ...item, ...data } : item)); setSelected({ ...selected, ...data })
  }
  const issueCertificate = async () => {
    if (!selected || selected.status !== 'passed') return
    setIssuing(true); setError('')
    try {
      const { data: assessment, error: assessmentError } = await api.from('assessments').select('module_id, modules(cohort_id)').eq('id', selected.assessment_id).single()
      if (assessmentError) throw assessmentError
      const { data: enrolment, error: enrolmentError } = await api.from('enrolments').select('cohort_id, track').eq('user_id', selected.user_id).in('status', ['enrolled', 'active', 'completed']).order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (enrolmentError) throw enrolmentError
      const cohortId = enrolment?.cohort_id || assessment.modules?.cohort_id
      if (!cohortId) throw new Error('The student does not have a cohort for certification')
      const track = enrolment?.track || 'Finsoft'
      const { data: existing, error: lookupError } = await api
        .from('certifications')
        .select('id')
        .eq('user_id', selected.user_id)
        .eq('cohort_id', cohortId)
        .eq('track', track)
        .is('partner_course_id', null)
        .maybeSingle()
      if (lookupError) throw lookupError
      let certification = existing
      if (certification) {
        const { error: updateError } = await api
          .from('certifications')
          .update({ status: 'pending', final_grade: Number(score), updated_at: new Date().toISOString() })
          .eq('id', certification.id)
        if (updateError) throw updateError
      } else {
        const { data: inserted, error: insertError } = await api
          .from('certifications')
          .insert({ user_id: selected.user_id, cohort_id: cohortId, track, status: 'pending', final_grade: Number(score) })
          .select('id')
          .single()
        if (insertError) throw insertError
        certification = inserted
      }
      const { error: issueError } = await api.rpc('issue_certificate', { p_certification_id: certification.id })
      if (issueError) throw issueError
      setIssued(true)
    } catch (issueError) { setError(issueError.message || 'Unable to issue certificate') } finally { setIssuing(false) }
  }
  const filtered = useMemo(() => submissions.filter((item) => (!search || `${item.fellow?.name || ''} ${item.title}`.toLowerCase().includes(search.toLowerCase())) && (filter === 'all' || item.status === filter)), [submissions, search, filter])

  return (
    <div className="w-full space-y-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Panel Review</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Review live capstone submissions and record certification decisions.</p>
      </div>
      {error && <p className="mb-4 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {issued && <p className="mb-4 rounded-md bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-900/50 p-3 text-sm text-slate-700 dark:text-slate-300">Certificate issued and available for verification.</p>}
      <div className="mb-5 flex gap-3">
        <Input placeholder="Search fellow or assessment" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-44 dark:border-gray-800"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="submitted">Pending</SelectItem>
            <SelectItem value="passed">Approved</SelectItem>
            <SelectItem value="remediation">Remediation</SelectItem>
            <SelectItem value="failed">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="dark:border-gray-800">
          <CardHeader>
            <CardTitle className="text-sm">Submissions ({submissions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading && <p className="text-sm text-gray-500 dark:text-gray-400">Loading...</p>}
            {!loading && filtered.length === 0 && <p className="text-sm text-gray-500 dark:text-gray-400">No capstone submissions found.</p>}
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { choose(item); setIssued(false) }}
                className={`w-full rounded border p-3 text-left transition-colors ${
                  selected?.id === item.id
                    ? 'border-deep-600 bg-deep-50 dark:border-deep-500 dark:bg-deep-950/40'
                    : 'border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/60'
                }`}
              >
                <p className="text-xs font-medium text-gray-900 dark:text-white">{item.fellow?.name || item.fellow?.email || 'Student'}</p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400">{item.title}</p>
                <Badge variant="outline" className="mt-2">{label[item.status] || item.status}</Badge>
              </button>
            ))}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2 dark:border-gray-800">
          <CardHeader>
            <CardTitle className="text-sm">{selected ? `${selected.fellow?.name || 'Student'} · ${selected.title}` : 'Select a submission'}</CardTitle>
          </CardHeader>
          {selected ? (
            <CardContent className="space-y-4">
              <p className="rounded border border-gray-100 dark:border-gray-800 p-3 text-xs text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-900/40">
                {selected.content_url || 'No deliverable URL provided.'}
              </p>
              <Input type="number" min="0" max="100" placeholder="Score 0-100" value={score} onChange={(event) => setScore(event.target.value)} />
              <textarea
                rows={5}
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
                className="w-full rounded border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800 text-gray-900 dark:text-white p-2 text-sm"
                placeholder="Panel feedback"
              />
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => save('passed')}>Approve</Button>
                <Button variant="outline" onClick={() => save('remediation')}>Request remediation</Button>
                <Button variant="destructive" onClick={() => save('failed')}>Reject</Button>
                {selected.status === 'passed' && (
                  <Button variant="secondary" onClick={issueCertificate} disabled={issuing || issued}>
                    {issued ? 'Certificate issued' : issuing ? 'Issuing...' : 'Issue certificate'}
                  </Button>
                )}
              </div>
            </CardContent>
          ) : (
            <CardContent className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
              <ClipboardList size={24} className="mx-auto mb-2" />
              Choose a capstone submission to review.
            </CardContent>
          )}
        </Card>
      </div>
      <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
        <FileText size={13} className="mr-1 inline" />
        Panel decisions are stored on the submission record and feed certification readiness.
      </p>
    </div>
  )
}
