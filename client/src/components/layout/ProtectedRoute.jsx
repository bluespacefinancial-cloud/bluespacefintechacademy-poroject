import { Navigate, useLocation } from 'react-router-dom'
import { LOGIN_PATHS } from '../../lib/authPolicy'
import { useAuth } from '../../context/AuthContext'

export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return null
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (user.forcePasswordChange) return <Navigate to={LOGIN_PATHS[user.type] || '/student-login'} replace />

  if (roles && !roles.includes(user.type)) {
    return <Navigate to="/unauthorized" />
  }

  return children
}
