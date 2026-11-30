import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PropTypes from 'prop-types'
import {
  BookOpen,
  ClipboardList,
  Users,
  ArrowRight,
  Plus,
  Briefcase,
  FileText,
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { getCurrentProfile } from '../lib/profile'
import { api } from '../lib/backend'
import WelcomeGuide from '../components/WelcomeGuide'
import DashboardHeader from '../components/dashboard/DashboardHeader'
import MetricCard from '../components/dashboard/MetricCard'
import WorkQueue from '../components/dashboard/WorkQueue'
import { EmptyState } from '../components/ui/empty-state'

const emptyData = {
  profile: null,
  courses: [],
  drafts: 0,
  submitted: 0,
  published: 0,
  totalEnrolments: 0,
}

export default function PartnerDashboard({ user }) {
  const [data, setData] = useState(emptyData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tourOpen, setTourOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const profile = await getCurrentProfile()
        if (!profile) throw new Error('Your partner profile could not be found')
        if (!profile.partner_id) {
          if (!cancelled) setData({ ...emptyData, profile })
          return
        }

        const courseResult = await api
          .from('partner_courses')
          .select('id, title, status, submitted_at, created_at')
          .eq('partner_id', profile.partner_id)
          .order('created_at', { ascending: false })
        if (courseResult.error) throw courseResult.error

        const courses = courseResult.data || []
        const courseIds = courses.map((course) => course.id)

        // Keep the learner count scoped to this partner's courses. RLS is
        // scoped as well, but the explicit filter makes the intent local.
        let totalEnrolments = 0
        if (courseIds.length) {
          const enrolmentResult = await api
            .from('partner_course_enrolments')
            .select('id', { count: 'exact', head: true })
            .in('course_id', courseIds)
          if (enrolmentResult.error) throw enrolmentResult.error
          totalEnrolments = enrolmentResult.count || 0
        }

        const drafts = courses.filter((c) => c.status === 'draft').length
        const submitted = courses.filter((c) => c.status === 'submitted' || c.status === 'under_review').length
        const published = courses.filter((c) => c.status === 'published').length

        if (!cancelled) {
          setData({
            profile,
            courses,
            drafts,
            submitted,
            published,
            totalEnrolments,
          })
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || 'Unable to load partner dashboard')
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
        <p className="text-sm font-medium text-gray-500">Loading your partner studio...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-800 dark:text-red-300">
        <p className="font-semibold">Unable to load dashboard</p>
        <p className="mt-1 text-xs">{error}</p>
      </div>
    )
  }

  if (!data.profile?.partner_id) return (
    <div className="space-y-6">
      <DashboardHeader title="Partner workspace" subtitle={`Welcome, ${data.profile?.name || user?.name || 'Partner'}. Your academy access is approved.`} />
      <Card><CardContent className="p-6 sm:p-8"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your next step</p><h2 className="mt-3 text-xl font-bold text-foreground">Your organisation setup is next</h2><p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">An academy administrator needs to link your account to an organisation before you can create courses. Contact the academy team to complete this assignment.</p><Button asChild variant="outline" className="mt-5"><Link to="/profile-settings">Review your profile</Link></Button></CardContent></Card>
    </div>
  )

  const recentCourses = data.courses.slice(0, 5)

  return (
    <div className="w-full space-y-6">
      <DashboardHeader
        dataTour="partner-header"
        title="Partner Course Studio"
        subtitle={`Welcome back, ${data.profile?.name || user?.name || 'Partner'}. Manage your organisation’s courses, drafts and submissions for review.`}
        onStartTour={() => setTourOpen(true)}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild size="sm" className="bg-deep-600 text-white hover:bg-deep-700">
              <Link to="/partner-courses">
                <Plus size={14} className="mr-1.5" />
                New Course
              </Link>
            </Button>
          </div>
        }
      />

      {/* Metrics Row */}
      <WorkQueue description="Prepare content, submit it for academy review and track published learning." items={[
        { to: '/partner-courses', label: 'Drafts & requested revisions', detail: 'Complete lessons and assets before submitting for review.', count: data.drafts + data.courses.filter((course) => course.status === 'changes_requested').length, unit: 'to prepare' },
        { to: '/partner-courses', label: 'Track academy review', detail: 'Check review status and respond to requested changes.', count: data.submitted, unit: 'in review' },
        { to: '/partner-organisation', label: 'Maintain your organisation', detail: 'Keep your organisation profile and contact information current.' },
      ]} />

      <div data-tour="partner-metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Your courses"
          value={data.courses.length}
          icon={BookOpen}
          helper="Courses owned by your organisation"
          to="/partner-courses"
        />
        <MetricCard
          label="Drafts"
          value={data.drafts}
          icon={FileText}
          helper="Unpublished course drafts"
          to="/partner-courses"
        />
        <MetricCard
          label="Submitted for review"
          value={data.submitted}
          icon={ClipboardList}
          helper="Awaiting academy approval"
          to="/partner-courses"
        />
        <MetricCard
          label="Student enrolments"
          value={data.totalEnrolments}
          icon={Users}
          helper="Learners across your courses"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Courses (2/3) */}
        <Card data-tour="partner-courses" className="lg:col-span-2 border border-border shadow-sm rounded-xl bg-card overflow-hidden">
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border bg-muted/30">
            <div>
              <h3 className="text-base font-bold text-foreground leading-tight">Recent courses</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">Courses owned by your organisation</p>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0 text-xs border-border">
              <Link to="/partner-courses">
                Open course studio
                <ArrowRight size={13} className="ml-1.5" />
              </Link>
            </Button>
          </div>
          <CardContent className="p-5">
            {recentCourses.length === 0 ? (
              <div className="py-16 text-center">
                <EmptyState
                  icon={Briefcase}
                  title="No courses yet"
                  description="Create your first course in the Course Studio to begin offering partner electives to academy fellows."
                  action={
                    <Button asChild size="sm" className="bg-deep-600 text-white hover:bg-deep-700">
                      <Link to="/partner-courses">
                        <Plus size={14} className="mr-1.5" />
                        Create course
                      </Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="space-y-3">
                {recentCourses.map((course) => (
                  <div
                    key={course.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border p-3.5 hover:border-deep-600/30 dark:hover:border-bluespace-400 transition-colors bg-card"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground truncate" title={course.title}>{course.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(course.created_at).toLocaleDateString()} ·{' '}
                        {course.status.replace('_', ' ')}
                      </p>
                    </div>
                    <Badge
                      variant={
                        course.status === 'published'
                          ? 'solidEmerald'
                          : course.status === 'draft'
                          ? 'secondary'
                          : 'solidAmber'
                      }
                      className="text-[11px] font-bold shrink-0 capitalize"
                    >
                      {course.status.replace('_', ' ')}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Studio actions (1/3) */}
        <Card data-tour="partner-actions" className="border border-border shadow-sm rounded-xl bg-card overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-5 py-4 border-b border-border bg-muted/30">
              <h3 className="text-base font-bold text-foreground leading-tight">Studio actions</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">Quick actions for partner course operations</p>
            </div>
            <CardContent className="p-4 space-y-2">
              <Link
                to="/partner-courses"
                className="flex items-center justify-between p-3 rounded-lg border border-border hover:border-deep-600/30 dark:hover:border-bluespace-400 transition-colors bg-card text-xs font-semibold text-foreground"
              >
                <div className="flex items-center gap-2.5">
                  <BookOpen size={16} className="text-deep-600 dark:text-bluespace-300 shrink-0" />
                  <span>Course Studio</span>
                </div>
                <ArrowRight size={13} className="text-muted-foreground" />
              </Link>

              <Link
                to="/partner-organisation"
                className="flex items-center justify-between p-3 rounded-lg border border-border hover:border-deep-600/30 dark:hover:border-bluespace-400 transition-colors bg-card text-xs font-semibold text-foreground"
              >
                <div className="flex items-center gap-2.5">
                  <Users size={16} className="text-deep-600 dark:text-bluespace-300 shrink-0" />
                  <span>Organisation Profile</span>
                </div>
                <ArrowRight size={13} className="text-muted-foreground" />
              </Link>
            </CardContent>
          </div>
          <div className="p-4 bg-muted/20 border-t border-border">
            <Button asChild variant="outline" size="sm" className="w-full text-xs border-border">
              <Link to="/partner-courses">View All Courses ({data.courses.length})</Link>
            </Button>
          </div>
        </Card>
      </div>

      <WelcomeGuide
        role="Partner"
        forceOpen={tourOpen}
        onClose={() => setTourOpen(false)}
      />
    </div>
  )
}

PartnerDashboard.propTypes = {
  user: PropTypes.object,
}
