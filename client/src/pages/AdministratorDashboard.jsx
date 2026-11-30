import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PropTypes from 'prop-types'
import { Users, GraduationCap, ClipboardList, Briefcase, ArrowRight, Shield } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { api } from '../lib/backend'
import WelcomeGuide from '../components/WelcomeGuide'
import DashboardHeader from '../components/dashboard/DashboardHeader'
import MetricCard from '../components/dashboard/MetricCard'
import WorkQueue from '../components/dashboard/WorkQueue'
const emptyData = { activeCohorts: 0, activeFellows: 0, pendingApplications: 0, partnerReviews: 0, cohorts: [], applications: [], courses: [], cohortEnrollment: [], lessonTypes: [] }

export default function AdministratorDashboard({ user }) {
  const [data, setData] = useState(emptyData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tourOpen, setTourOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [cohortCount, fellowCount, applicationCount, courseCount, cohorts, applications, courses, enrolmentRows, lessonRows] = await Promise.all([
          api.from('cohorts').select('id', { count: 'exact', head: true }).eq('status', 'active'),
          api.from('enrolments').select('id', { count: 'exact', head: true }).in('status', ['enrolled', 'active']),
          api.from('academy_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
          api.from('partner_courses').select('id', { count: 'exact', head: true }).in('status', ['submitted', 'under_review']),
          api.from('cohorts').select('id, name, status, start_date, capacity').in('status', ['active', 'planned']).order('start_date').limit(5),
          api.from('academy_applications').select('id, name, email, requested_role, track, created_at').eq('status', 'pending').order('created_at', { ascending: true }).limit(5),
          api.from('partner_courses').select('id, title, status, submitted_at').in('status', ['submitted', 'under_review']).order('submitted_at', { ascending: true }).limit(5),
          api.from('enrolments').select('cohort_id, status, cohorts(name)').in('status', ['enrolled', 'active']),
          api.from('lessons').select('type'),
        ])
        const failure = [cohortCount, fellowCount, applicationCount, courseCount, cohorts, applications, courses, enrolmentRows, lessonRows].find((item) => item.error)
        if (failure?.error) throw failure.error

        // Cohort enrollment: count active fellows per cohort
        const enrolmentData = enrolmentRows.data || []
        const cohortMap = new Map((cohorts.data || []).map((c) => [c.id, c.name]))
        const cohortCounts = new Map()
        for (const row of enrolmentData) {
          const cid = row.cohort_id
          if (row.cohorts?.name) cohortMap.set(cid, row.cohorts.name)
          cohortCounts.set(cid, (cohortCounts.get(cid) || 0) + 1)
        }
        const cohortEnrollment = Array.from(cohortCounts.entries()).map(([cid, count]) => ({
          cohort: cohortMap.get(cid) || 'Unknown',
          fellows: count,
        })).sort((a, b) => b.fellows - a.fellows)

        // Lesson type distribution
        const lessonData = lessonRows.data || []
        const typeCounts = new Map()
        for (const row of lessonData) {
          typeCounts.set(row.type, (typeCounts.get(row.type) || 0) + 1)
        }
        const lessonTypes = Array.from(typeCounts.entries()).map(([type, count]) => ({
          name: type.replace('_', ' '),
          value: count,
        }))

        if (!cancelled) setData({
          activeCohorts: cohortCount.count || 0,
          activeFellows: fellowCount.count || 0,
          pendingApplications: applicationCount.count || 0,
          partnerReviews: courseCount.count || 0,
          cohorts: cohorts.data || [],
          applications: applications.data || [],
          courses: courses.data || [],
          cohortEnrollment,
          lessonTypes,
        })
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || 'Unable to load academy operations')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  if (loading) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm font-medium text-gray-500">Loading academy operations...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-800 dark:text-red-300">
        <p className="font-semibold">Unable to load academy operations</p>
        <p className="mt-1 text-xs">{error}</p>
      </div>
    )
  }

  return (
    <div className="w-full space-y-6">
      <DashboardHeader
        dataTour="admin-header"
        title="Academy operations"
        subtitle={`Welcome, ${user?.name || 'Administrator'}. Review admissions, track cohorts, and oversee partner curriculum.`}
        onStartTour={() => setTourOpen(true)}
        actions={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="border-border">
              <Link to="/applications">
                <ClipboardList size={14} className="mr-1.5" />
                Review applications
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="border-border">
              <Link to="/audit-log">
                <Shield size={14} className="mr-1.5" />
                Audit log
              </Link>
            </Button>
            <Button asChild size="sm" className="bg-deep-600 text-white hover:bg-deep-700">
              <Link to="/cohorts">Manage cohorts</Link>
            </Button>
          </div>
        }
      />

      <WorkQueue description="Move applicants into cohorts, prepare delivery, then review outcomes." items={[
        { to: '/applications', label: '1. Review admissions', detail: 'Approve or reject applications. Student approval includes cohort and track assignment.', count: data.pendingApplications },
        { to: '/instructor-assignments', label: '2. Prepare delivery', detail: 'Assign instructors, check cohort coverage and publish curriculum.' },
        { to: '/panel-review', label: '3. Review completion', detail: 'Review capstones and issue certificates after approval.' },
      ]} />
      {/* Metrics Row */}
      <div data-tour="admin-metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Active cohorts"
          value={data.activeCohorts}
          icon={GraduationCap}
          helper="Running academy cohorts"
          to="/cohorts"
        />
        <MetricCard
          label="Current fellows"
          value={data.activeFellows}
          icon={Users}
          helper="Enrolled active students"
          to="/enrolments"
        />
        <MetricCard
          label="Applications to review"
          value={data.pendingApplications}
          icon={ClipboardList}
          helper="Pending candidate queue"
          to="/applications"
        />
        <MetricCard
          label="Partner course reviews"
          value={data.partnerReviews}
          icon={Briefcase}
          helper="Curricula awaiting approval"
          to="/partner-course-review"
        />
      </div>

      {/* Grid: Applications + Partner Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card data-tour="admin-applications" className="border border-border shadow-sm rounded-xl bg-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
            <div>
              <h3 className="text-base font-bold text-foreground leading-tight">Pending applications</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">Candidate applications awaiting admissions decision</p>
            </div>
            <Button asChild variant="outline" size="sm" className="text-xs border-border">
              <Link to="/applications">
                Open queue
                <ArrowRight size={13} className="ml-1.5" />
              </Link>
            </Button>
          </div>
          <CardContent className="p-5">
            {data.applications.length === 0 ? (
              <div className="py-8 text-center">
                <div className="w-10 h-10 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground mx-auto mb-2.5">
                  <ClipboardList size={18} />
                </div>
                <p className="text-sm font-semibold text-foreground">No applications waiting</p>
                <p className="mt-1 text-xs text-muted-foreground">All student and partner applications have been reviewed.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.applications.map((item) => (
                  <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border p-3 hover:border-deep-600/30 dark:hover:border-bluespace-400 transition-colors bg-card">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground truncate">{item.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground truncate">
                        {item.email}{item.track ? ` • ${item.track}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-600 text-white capitalize">
                        {item.requested_role}
                      </span>
                      <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-xs border-border">
                        <Link to="/applications">Review</Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-tour="admin-partner-reviews" className="border border-border shadow-sm rounded-xl bg-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
            <div>
              <h3 className="text-base font-bold text-foreground leading-tight">Partner course reviews</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">Partner courses submitted for curriculum audit</p>
            </div>
            <Button asChild variant="outline" size="sm" className="text-xs border-border">
              <Link to="/partner-course-review">
                Review courses
                <ArrowRight size={13} className="ml-1.5" />
              </Link>
            </Button>
          </div>
          <CardContent className="p-5">
            {data.courses.length === 0 ? (
              <div className="py-8 text-center">
                <div className="w-10 h-10 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground mx-auto mb-2.5">
                  <Briefcase size={18} />
                </div>
                <p className="text-sm font-semibold text-foreground">No partner courses to review</p>
                <p className="mt-1 text-xs text-muted-foreground">No pending partner submissions at this time.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.courses.map((item) => (
                  <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border p-3 hover:border-deep-600/30 dark:hover:border-bluespace-400 transition-colors bg-card">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground truncate">{item.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.submitted_at ? `Submitted ${new Date(item.submitted_at).toLocaleDateString()}` : 'Date unavailable'}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[11px] font-medium shrink-0 capitalize border-border">
                      {item.status ? item.status.replace('_', ' ') : 'under review'}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Cohorts Card */}
      <Card data-tour="admin-cohorts" className="border border-border shadow-sm rounded-xl bg-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
          <div>
            <h3 className="text-base font-bold text-foreground leading-tight">Upcoming and active cohorts</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Cohort scheduling, enrollment statuses, and capacities</p>
          </div>
          <Button asChild variant="outline" size="sm" className="text-xs border-border">
            <Link to="/cohorts">
              Manage cohorts
              <ArrowRight size={13} className="ml-1.5" />
            </Link>
          </Button>
        </div>
        <CardContent className="p-5">
          {data.cohorts.length === 0 ? (
            <div className="py-8 text-center">
              <div className="w-10 h-10 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground mx-auto mb-2.5">
                <GraduationCap size={18} />
              </div>
              <p className="text-sm font-semibold text-foreground">No active or planned cohorts</p>
              <p className="mt-1 text-xs text-muted-foreground">Create a cohort to begin enrolling students.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.cohorts.map((cohort) => (
                <div key={cohort.id} className="flex items-center justify-between rounded-lg border border-border p-3.5 hover:border-deep-600/30 dark:hover:border-bluespace-400 transition-colors bg-card">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground truncate">{cohort.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Starts {new Date(`${cohort.start_date}T00:00:00`).toLocaleDateString()} • Capacity {cohort.capacity}
                    </p>
                  </div>
                  <Badge variant={cohort.status === 'active' ? 'secondary' : 'outline'} className="text-[11px] font-medium capitalize shrink-0 ml-2 border-border">
                    {cohort.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card data-tour="admin-analytics" className="border-border shadow-none"><CardContent className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold text-foreground">Delivery overview</h2><p className="mt-1 text-sm text-muted-foreground">Current active enrolments by cohort and lesson formats in the curriculum.</p></div><Button asChild variant="outline" size="sm"><Link to="/reports">Open reports</Link></Button></div><div className="mt-5 grid gap-6 md:grid-cols-2"><div><h3 className="mb-3 text-sm font-semibold text-foreground">Cohort enrolments</h3>{data.cohortEnrollment.length ? <ul className="divide-y divide-border">{data.cohortEnrollment.map((row) => <li key={row.cohort} className="flex items-center justify-between gap-3 py-3 text-sm"><span className="text-muted-foreground">{row.cohort}</span><span className="font-semibold tabular-nums text-foreground">{row.fellows}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No active enrolments yet.</p>}</div><div><h3 className="mb-3 text-sm font-semibold text-foreground">Lesson formats</h3>{data.lessonTypes.length ? <ul className="divide-y divide-border">{data.lessonTypes.map((row) => <li key={row.name} className="flex items-center justify-between gap-3 py-3 text-sm"><span className="capitalize text-muted-foreground">{row.name}</span><span className="font-semibold tabular-nums text-foreground">{row.value}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No learning content yet.</p>}</div></div></CardContent></Card>

      <WelcomeGuide
        role="Administrator"
        forceOpen={tourOpen}
        onClose={() => setTourOpen(false)}
      />
    </div>
  )
}

AdministratorDashboard.propTypes = {
  user: PropTypes.object,
}
