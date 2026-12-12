import { Navigate, Outlet } from 'react-router-dom'
import { homeForRole, useAuth } from './AuthProvider'
import type { Role } from '../lib/types'
import { Icon } from '../components/Icon'

export default function RequireRole({ roles }: { roles: Role[] }) {
  const { profile, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <div className="flex items-center gap-3 text-primary">
          <Icon name="loader" size={22} className="animate-spin" />
          <span className="text-sm font-semibold">Apertura Solco…</span>
        </div>
      </div>
    )
  }
  if (!profile) return <Navigate to="/login" replace />
  if (!roles.includes(profile.role)) return <Navigate to={homeForRole(profile.role)} replace />
  return <Outlet />
}