import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ShieldAlert } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { useAuth } from '../context/AuthContext'
const dashboards = {
  Student: lazy(() => import('./StudentDashboard')),
  Instructor: lazy(() => import('./InstructorDashboard')),
  Administrator: lazy(() => import('./AdministratorDashboard')),
  Partner: lazy(() => import('./PartnerDashboard')),
}

export default function Dashboard() {
  const { user } = useAuth()

  const RoleDashboard = dashboards[user?.type]
  if (RoleDashboard) return <Suspense fallback={<p role="status" className="py-16 text-center text-sm text-muted-foreground">Loading your workspace…</p>}><RoleDashboard user={user} /></Suspense>

  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader>
        <ShieldAlert className="text-slate-600" size={24} />
        <CardTitle className="text-lg">Dashboard access is not set up</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-gray-600">Your account does not have an academy role yet. Contact an academy administrator for help.</p>
        <Button asChild variant="outline"><Link to="/student-login">Return to sign in <ArrowRight size={14} className="ml-2" /></Link></Button>
      </CardContent>
    </Card>
  )
}
